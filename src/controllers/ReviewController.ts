import { Request, Response } from "express";
import mongoose from "mongoose";
import Order from "../models/order";
import Restaurant from "../models/restaurant";

const PAGE_SIZE = 5;

const reviewsOf = (restaurantId: mongoose.Types.ObjectId) => ({
  restaurant: restaurantId,
  "review.rating": { $gte: 1 },
});

const summarizeReviews = async (restaurantId: mongoose.Types.ObjectId) => {
  const groups: { _id: number; count: number }[] = await Order.aggregate([
    { $match: reviewsOf(restaurantId) },
    { $group: { _id: "$review.rating", count: { $sum: 1 } } },
  ]);

  const count = groups.reduce((total, group) => total + group.count, 0);
  const stars = groups.reduce(
    (total, group) => total + group._id * group.count,
    0
  );

  return {
    average: count ? Math.round((stars / count) * 10) / 10 : 0,
    count,
    // How many people gave 5, 4, 3, 2 and 1 stars.
    breakdown: [5, 4, 3, 2, 1].map((rating) => ({
      rating,
      count: groups.find((group) => group._id === rating)?.count ?? 0,
    })),
  };
};

const saveReview = async (req: Request, res: Response) => {
  try {
    const { orderId } = req.params;

    const order = mongoose.isValidObjectId(orderId)
      ? await Order.findOne({ _id: orderId, user: req.userId })
      : null;

    if (!order?.restaurant) {
      return res.status(404).json({ message: "Order not found" });
    }

    // totalAmount is only set by Stripe, so an owner cannot collect reviews by marking
    // unpaid orders as delivered.
    if (order.status !== "delivered" || order.totalAmount == null) {
      return res
        .status(409)
        .json({ message: "You can review an order once it is delivered" });
    }

    if (
      await Restaurant.exists({ _id: order.restaurant, user: req.userId })
    ) {
      return res
        .status(403)
        .json({ message: "You cannot review your own restaurant" });
    }

    order.review = {
      rating: req.body.rating,
      comment: req.body.comment ?? "",
      createdAt: new Date(),
    };
    await order.save();

    const { average, count } = await summarizeReviews(order.restaurant);
    await Restaurant.updateOne(
      { _id: order.restaurant },
      { ratingAverage: average, ratingCount: count }
    );

    res.json(order.review);
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Unable to save your review" });
  }
};

const getRestaurantReviews = async (req: Request, res: Response) => {
  try {
    const { restaurantId } = req.params;

    if (!mongoose.isValidObjectId(restaurantId)) {
      return res.status(404).json({ message: "restaurant not found" });
    }

    const id = new mongoose.Types.ObjectId(restaurantId);
    const page = Math.max(1, parseInt(String(req.query.page)) || 1);

    const orders = await Order.find(reviewsOf(id))
      .sort({ "review.createdAt": -1, _id: 1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .select("review deliveryDetails.name")
      .lean();

    const summary = await summarizeReviews(id);

    res.json({
      // Public, so a first name is all it says about the customer.
      data: orders.map(({ review, deliveryDetails }) => ({
        ...review,
        name: deliveryDetails?.name.trim().split(/\s+/)[0] ?? "",
      })),
      summary,
      pagination: {
        total: summary.count,
        page,
        pages: Math.ceil(summary.count / PAGE_SIZE),
      },
    });
  } catch (error) {
    console.log(error);
    res.status(500).json({ message: "Unable to load reviews" });
  }
};

export default {
  saveReview,
  getRestaurantReviews,
};
