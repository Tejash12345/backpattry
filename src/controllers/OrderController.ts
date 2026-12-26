import Stripe from "stripe";
import mongoose from "mongoose";
import { Request, Response } from "express";
import Restaurant, { MenuItemType } from "../models/restaurant";
import Order from "../models/order";
import { env, frontendUrl } from "../config/env";

// new Stripe() throws without a key, so create the client on first use.
let stripeClient: Stripe | undefined;
const getStripe = () => (stripeClient ??= new Stripe(env("STRIPE_API_KEY")));

// The site shows every price in rupees, so that is what customers are charged.
const currency = () =>
  (process.env.STRIPE_CURRENCY || "inr").trim().toLowerCase();

const getMyOrders = async (req: Request, res: Response) => {
  try {
    const orders = await Order.find({ user: req.userId })
      .sort({ createdAt: -1 })
      .populate("restaurant")
      .populate("user");

    res.json(orders);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "something went wrong" });
  }
};

type CheckoutSessionRequest = {
  cartItems: {
    menuItemId: string;
    name: string;
    quantity: string;
  }[];
  deliveryDetails: {
    email: string;
    name: string;
    addressLine1: string;
    city: string;
  };
  restaurantId: string;
};

const stripeWebhookHandler = async (req: Request, res: Response) => {
  let event;

  try {
    const sig = req.headers["stripe-signature"];
    event = getStripe().webhooks.constructEvent(
      req.body,
      sig as string,
      env("STRIPE_WEBHOOK_SECRET")
    );
  } catch (error: any) {
    console.log(error);
    return res.status(400).send(`Webhook error: ${error.message}`);
  }

  if (event.type === "checkout.session.completed") {
    try {
      const orderId = event.data.object.metadata?.orderId;
      const order = mongoose.isValidObjectId(orderId)
        ? await Order.findById(orderId)
        : null;

      if (!order) {
        return res.status(404).json({ message: "Order not found" });
      }

      order.totalAmount = event.data.object.amount_total;
      // Stripe can deliver an event more than once; do not move an order the
      // restaurant has already progressed back to "paid".
      if (order.status === "placed") {
        order.status = "paid";
      }

      await order.save();
    } catch (error) {
      console.log(error);
      // A 5xx makes Stripe retry the event.
      return res.status(500).json({ message: "Unable to update order" });
    }
  }

  res.status(200).send();
};

const createCheckoutSession = async (req: Request, res: Response) => {
  try {
    const checkoutSessionRequest: CheckoutSessionRequest = req.body;

    const { cartItems } = checkoutSessionRequest;

    if (
      !Array.isArray(cartItems) ||
      cartItems.length === 0 ||
      !cartItems.every((item) => /^[1-9]\d*$/.test(String(item?.quantity)))
    ) {
      return res
        .status(400)
        .json({ message: "Cart must contain items with a valid quantity" });
    }

    const restaurant = mongoose.isValidObjectId(
      checkoutSessionRequest.restaurantId
    )
      ? await Restaurant.findById(checkoutSessionRequest.restaurantId)
      : null;

    if (!restaurant) {
      return res.status(404).json({ message: "Restaurant not found" });
    }

    const missingItem = cartItems.find(
      (cartItem) =>
        !restaurant.menuItems.some(
          (item) => item._id.toString() === String(cartItem.menuItemId)
        )
    );

    if (missingItem) {
      return res.status(400).json({
        message:
          "An item in your cart is no longer on the menu. Please remove it and try again.",
      });
    }

    const newOrder = new Order({
      restaurant: restaurant,
      user: req.userId,
      status: "placed",
      deliveryDetails: checkoutSessionRequest.deliveryDetails,
      cartItems,
      createdAt: new Date(),
    });

    // Catch missing delivery details before a Stripe session exists for them.
    const invalid = newOrder.validateSync();
    if (invalid) {
      return res.status(400).json({ message: invalid.message });
    }

    const lineItems = createLineItems(
      checkoutSessionRequest,
      restaurant.menuItems
    );

    const session = await createSession(
      lineItems,
      newOrder._id.toString(),
      restaurant.deliveryPrice,
      restaurant._id.toString()
    );

    if (!session.url) {
      return res.status(500).json({ message: "Error creating stripe session" });
    }

    await newOrder.save();
    res.json({ url: session.url });
  } catch (error: any) {
    console.log(error);
    res.status(500).json({ message: error?.raw?.message || "Unable to create checkout session" });
  }
};

const createLineItems = (
  checkoutSessionRequest: CheckoutSessionRequest,
  menuItems: MenuItemType[]
) => {
  const lineItems = checkoutSessionRequest.cartItems.map((cartItem) => {
    const menuItem = menuItems.find(
      (item) => item._id.toString() === cartItem.menuItemId.toString()
    );

    if (!menuItem) {
      throw new Error(`Menu item not found: ${cartItem.menuItemId}`);
    }

    const line_item: Stripe.Checkout.SessionCreateParams.LineItem = {
      price_data: {
        currency: currency(),
        // Older records can hold fractions, which Stripe rejects.
        unit_amount: Math.round(menuItem.price),
        product_data: {
          name: menuItem.name,
        },
      },
      quantity: parseInt(cartItem.quantity),
    };

    return line_item;
  });

  return lineItems;
};

const createSession = async (
  lineItems: Stripe.Checkout.SessionCreateParams.LineItem[],
  orderId: string,
  deliveryPrice: number,
  restaurantId: string
) => {
  const sessionData = await getStripe().checkout.sessions.create({
    line_items: lineItems,
    shipping_options: [
      {
        shipping_rate_data: {
          display_name: "Delivery",
          type: "fixed_amount",
          fixed_amount: {
            amount: Math.round(deliveryPrice),
            currency: currency(),
          },
        },
      },
    ],
    mode: "payment",
    metadata: {
      orderId,
      restaurantId,
    },
    success_url: `${frontendUrl()}/order-status?success=true`,
    cancel_url: `${frontendUrl()}/detail/${restaurantId}?cancelled=true`,
  });

  return sessionData;
};

export default {
  getMyOrders,
  createCheckoutSession,
  stripeWebhookHandler,
};
