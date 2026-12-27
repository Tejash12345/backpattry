import Stripe from "stripe";
import mongoose from "mongoose";
import { Request, Response } from "express";
import Restaurant, { MenuItemType } from "../models/restaurant";
import Order, { ORDER_USER_FIELDS } from "../models/order";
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
      .populate("restaurant", "-menuItems")
      .populate("user", ORDER_USER_FIELDS);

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
    shownPrice?: number;
  }[];
  deliveryDetails: {
    email: string;
    name: string;
    addressLine1: string;
    city: string;
  };
  restaurantId: string;
  shownDeliveryPrice?: number;
};

type OrderedItem = {
  menuItem: MenuItemType;
  quantity: number;
};

// Both the webhook and the customer's return from Stripe land here, often at the same
// moment, so each step is a single database update. Returns false without an order.
const markOrderPaid = async (session: Stripe.Checkout.Session) => {
  const orderId = session.metadata?.orderId;
  if (!mongoose.isValidObjectId(orderId)) {
    return false;
  }

  const { matchedCount } = await Order.updateOne(
    { _id: orderId },
    { $set: { totalAmount: session.amount_total } }
  );

  // Stripe can report a payment more than once; do not move an order the
  // restaurant has already progressed back to "paid".
  await Order.updateOne(
    { _id: orderId, status: "placed" },
    {
      $set: { status: "paid" },
      $push: { statusHistory: { status: "paid", at: new Date() } },
    }
  );

  return matchedCount > 0;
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

  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object;

    // Delayed payment methods complete checkout before the money arrives;
    // async_payment_succeeded follows once it does.
    if (session.payment_status === "unpaid") {
      return res.status(200).send();
    }

    try {
      if (!(await markOrderPaid(session))) {
        return res.status(404).json({ message: "Order not found" });
      }
    } catch (error) {
      console.log(error);
      // A 5xx makes Stripe retry the event.
      return res.status(500).json({ message: "Unable to update order" });
    }
  }

  res.status(200).send();
};

// Called when Stripe sends the customer back, so the order does not have to wait for the
// webhook. The answer comes from Stripe, never from the browser.
const confirmPayment = async (req: Request, res: Response) => {
  try {
    const { sessionId } = req.body;

    if (typeof sessionId !== "string" || !/^cs_\w{1,200}$/.test(sessionId)) {
      return res.status(400).json({ message: "Invalid payment reference" });
    }

    const session = await getStripe().checkout.sessions.retrieve(sessionId);
    const orderId = session.metadata?.orderId;

    if (
      !mongoose.isValidObjectId(orderId) ||
      !(await Order.exists({ _id: orderId, user: req.userId }))
    ) {
      return res.status(404).json({ message: "Order not found" });
    }

    const isPaid = session.payment_status !== "unpaid";
    if (isPaid) {
      await markOrderPaid(session);
    }

    res.json({ isPaid });
  } catch (error: any) {
    if (error?.code === "resource_missing") {
      return res.status(404).json({ message: "Order not found" });
    }
    console.log(error);
    res.status(500).json({ message: "Unable to confirm the payment" });
  }
};

const createCheckoutSession = async (req: Request, res: Response) => {
  try {
    const checkoutSessionRequest: CheckoutSessionRequest = req.body;

    const { cartItems, shownDeliveryPrice } = checkoutSessionRequest;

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

    // Names and prices come from the menu; the browser only picks what and how
    // many, so the saved order always matches what is charged.
    const orderedItems: OrderedItem[] = [];

    for (const cartItem of cartItems) {
      const menuItem = restaurant.menuItems.find(
        (item) => item._id.toString() === String(cartItem.menuItemId)
      );

      if (!menuItem) {
        return res.status(400).json({
          message:
            "An item in your cart is no longer on the menu. Check your cart and try again.",
        });
      }

      orderedItems.push({ menuItem, quantity: Number(cartItem.quantity) });
    }

    // The prices the customer saw are only compared, never charged. A page opened
    // before the site sent them does not have them.
    const isPriceChanged =
      cartItems.some(
        ({ shownPrice }, index) =>
          shownPrice !== undefined &&
          shownPrice !== orderedItems[index].menuItem.price
      ) ||
      (shownDeliveryPrice !== undefined &&
        shownDeliveryPrice !== restaurant.deliveryPrice);

    if (isPriceChanged) {
      return res.status(409).json({
        message:
          "A price has changed since you opened this menu. Check the new total and try again.",
      });
    }

    const createdAt = new Date();
    const newOrder = new Order({
      restaurant: restaurant,
      user: req.userId,
      status: "placed",
      deliveryDetails: checkoutSessionRequest.deliveryDetails,
      cartItems: orderedItems.map(({ menuItem, quantity }) => ({
        menuItemId: menuItem._id.toString(),
        name: menuItem.name,
        quantity,
        price: Math.round(menuItem.price),
      })),
      deliveryPrice: Math.round(restaurant.deliveryPrice),
      estimatedDeliveryTime: restaurant.estimatedDeliveryTime,
      statusHistory: [{ status: "placed", at: createdAt }],
      createdAt,
    });

    // Catch missing delivery details before a Stripe session exists for them.
    try {
      await newOrder.validate();
    } catch (error: any) {
      return res.status(400).json({ message: error.message });
    }

    const lineItems = createLineItems(orderedItems);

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

const createLineItems = (orderedItems: OrderedItem[]) => {
  const lineItems = orderedItems.map(({ menuItem, quantity }) => {
    const line_item: Stripe.Checkout.SessionCreateParams.LineItem = {
      price_data: {
        currency: currency(),
        // Older records can hold fractions, which Stripe rejects.
        unit_amount: Math.round(menuItem.price),
        product_data: {
          name: menuItem.name,
        },
      },
      quantity,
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
    success_url: `${frontendUrl()}/order-status?success=true&restaurantId=${restaurantId}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${frontendUrl()}/detail/${restaurantId}?cancelled=true`,
  });

  return sessionData;
};

export default {
  getMyOrders,
  createCheckoutSession,
  confirmPayment,
  stripeWebhookHandler,
};
