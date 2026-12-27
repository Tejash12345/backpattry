import { Request, Response } from "express";
import Restaurant from "../models/restaurant";
import cloudinary from "cloudinary";
import mongoose from "mongoose";
import Order, { ORDER_STATUSES, ORDER_USER_FIELDS } from "../models/order";

const getMyRestaurant = async (req: Request, res: Response) => {
  try {
    const restaurant = await Restaurant.findOne({ user: req.userId });
    if (!restaurant) {
      return res.status(404).json({ message: "restaurant not found" });
    }
    res.json(restaurant);
  } catch (error) {
    console.log("error", error);
    res.status(500).json({ message: "Error fetching restaurant" });
  }
};

const createMyRestaurant = async (req: Request, res: Response) => {
  try {
    const existingRestaurant = await Restaurant.findOne({ user: req.userId });

    if (existingRestaurant) {
      return res
        .status(409)
        .json({ message: "User restaurant already exists" });
    }

    if (!req.file) {
      return res.status(400).json({ message: "Restaurant image is required" });
    }

    const imageUrl = await uploadImage(req.file);

    // Named fields only: a caller must not be able to set the rating.
    const restaurant = new Restaurant({
      restaurantName: req.body.restaurantName,
      city: req.body.city,
      country: req.body.country,
      deliveryPrice: req.body.deliveryPrice,
      estimatedDeliveryTime: req.body.estimatedDeliveryTime,
      cuisines: req.body.cuisines,
      menuItems: req.body.menuItems,
    });
    restaurant.imageUrl = imageUrl;
    restaurant.user = new mongoose.Types.ObjectId(req.userId);
    restaurant.lastUpdated = new Date();
    await restaurant.save();

    res.status(201).send(restaurant);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

const updateMyRestaurant = async (req: Request, res: Response) => {
  try {
    const restaurant = await Restaurant.findOne({
      user: req.userId,
    });

    if (!restaurant) {
      return res.status(404).json({ message: "restaurant not found" });
    }

    restaurant.restaurantName = req.body.restaurantName;
    restaurant.city = req.body.city;
    restaurant.country = req.body.country;
    restaurant.deliveryPrice = req.body.deliveryPrice;
    restaurant.estimatedDeliveryTime = req.body.estimatedDeliveryTime;
    restaurant.cuisines = req.body.cuisines;
    restaurant.menuItems = req.body.menuItems;
    restaurant.lastUpdated = new Date();

    if (req.file) {
      const imageUrl = await uploadImage(req.file);
      restaurant.imageUrl = imageUrl;
    }

    await restaurant.save();
    res.status(200).send(restaurant);
  } catch (error) {
    console.log("error", error);
    res.status(500).json({ message: "Something went wrong" });
  }
};

const getMyRestaurantOrders = async (req: Request, res: Response) => {
  try {
    const restaurant = await Restaurant.findOne({ user: req.userId });
    if (!restaurant) {
      return res.status(404).json({ message: "restaurant not found" });
    }

    const orders = await Order.find({ restaurant: restaurant._id })
      .sort({ createdAt: -1 })
      .populate("restaurant", "-menuItems")
      .populate("user", ORDER_USER_FIELDS);

    res.json(orders);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "something went wrong" });
  }
};

const updateOrderStatus = async (req: Request, res: Response) => {
  try {
    const { orderId } = req.params;
    const { status } = req.body;

    if (!ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ message: "Invalid order status" });
    }

    if (!mongoose.isValidObjectId(orderId)) {
      return res.status(404).json({ message: "order not found" });
    }

    const order = await Order.findById(orderId);
    if (!order) {
      return res.status(404).json({ message: "order not found" });
    }

    const restaurant = await Restaurant.findById(order.restaurant);

    if (restaurant?.user?._id.toString() !== req.userId) {
      return res.status(401).send();
    }

    // totalAmount is only set by Stripe, and the site tells the customer of a "placed"
    // order that nothing was charged.
    if (status === "placed" && order.totalAmount != null) {
      return res.status(400).json({ message: "This order is already paid" });
    }

    if (order.status !== status) {
      order.status = status;
      order.statusHistory.push({ status, at: new Date() });
      await order.save();
    }

    res.status(200).json(order);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "unable to update order status" });
  }
};

const DAY_MS = 24 * 60 * 60 * 1000;

const isTimeZone = (value: unknown): value is string => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value as string });
    return typeof value === "string";
  } catch {
    return false;
  }
};

// Sales of the last 7, 30 or 90 calendar days in the owner's time zone, from paid
// orders only: an order has no totalAmount until Stripe confirms the payment.
const getMyRestaurantStats = async (req: Request, res: Response) => {
  try {
    const restaurant = await Restaurant.findOne({ user: req.userId });
    if (!restaurant) {
      return res.status(404).json({ message: "restaurant not found" });
    }

    const days = [7, 30, 90].includes(Number(req.query.days))
      ? Number(req.query.days)
      : 7;
    const timezone = isTimeZone(req.query.timeZone)
      ? req.query.timeZone
      : "Asia/Kolkata";

    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const daysAgo = (count: number) =>
      new Date(Date.parse(today) - count * DAY_MS).toISOString().slice(0, 10);
    const firstDay = daysAgo(days - 1);
    const previousFirstDay = daysAgo(days * 2 - 1);

    const [result] = await Order.aggregate([
      {
        $match: {
          restaurant: restaurant._id,
          totalAmount: { $ne: null },
          // A day of margin covers every time zone; the exact cut is made on "day".
          createdAt: {
            $gte: new Date(Date.parse(previousFirstDay) - DAY_MS),
          },
        },
      },
      {
        $set: {
          day: {
            $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone },
          },
        },
      },
      {
        $facet: {
          daily: [
            {
              $group: {
                _id: "$day",
                revenue: { $sum: "$totalAmount" },
                orders: { $sum: 1 },
              },
            },
          ],
          topItems: [
            { $match: { day: { $gte: firstDay } } },
            { $unwind: "$cartItems" },
            {
              $group: {
                _id: "$cartItems.menuItemId",
                name: { $last: "$cartItems.name" },
                quantity: { $sum: "$cartItems.quantity" },
              },
            },
            { $sort: { quantity: -1, name: 1 } },
            { $limit: 5 },
            { $project: { _id: 0 } },
          ],
        },
      },
    ]);

    type Day = { _id: string; revenue: number; orders: number };
    const salesOn = new Map<string, Day>(
      result.daily.map((day: Day) => [day._id, day])
    );
    const salesOf = (count: number, offset: number) =>
      Array.from({ length: count }, (_, index) => {
        const date = daysAgo(offset + count - 1 - index);
        const { revenue = 0, orders = 0 } = salesOn.get(date) ?? {};
        return { date, revenue, orders };
      });
    const totalOf = (sales: { revenue: number; orders: number }[]) => ({
      revenue: sales.reduce((total, day) => total + day.revenue, 0),
      orders: sales.reduce((total, day) => total + day.orders, 0),
    });

    const daily = salesOf(days, 0);

    res.json({
      days,
      ...totalOf(daily),
      previous: totalOf(salesOf(days, days)),
      daily,
      topItems: result.topItems,
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Unable to load your sales" });
  }
};

const uploadImage = async (file: Express.Multer.File) => {
  const image = file;
  const base64Image = Buffer.from(image.buffer).toString("base64");
  const dataURI = `data:${image.mimetype};base64,${base64Image}`;

  const uploadResponse = await cloudinary.v2.uploader.upload(dataURI);
  // The https URL: browsers block or warn on http images on an https page.
  return uploadResponse.secure_url;
};

export default {
  updateOrderStatus,
  getMyRestaurantStats,
  getMyRestaurantOrders,
  getMyRestaurant,
  createMyRestaurant,
  updateMyRestaurant,
};
