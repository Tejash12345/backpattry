import mongoose from "mongoose";

export const ORDER_STATUSES = [
  "placed",
  "paid",
  "inProgress",
  "outForDelivery",
  "delivered",
];

// The part of the customer that goes out with an order: not their login id or favourites.
export const ORDER_USER_FIELDS = "email name addressLine1 city country";

const reviewSchema = new mongoose.Schema(
  {
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: "" },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const statusChangeSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    at: { type: Date, required: true },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema({
  restaurant: { type: mongoose.Schema.Types.ObjectId, ref: "Restaurant" },
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  deliveryDetails: {
    email: { type: String, required: true },
    name: { type: String, required: true },
    addressLine1: { type: String, required: true },
    city: { type: String, required: true },
  },
  cartItems: [
    {
      menuItemId: { type: String, required: true },
      quantity: { type: Number, required: true },
      name: { type: String, required: true },
      // What one of these cost when it was ordered. Older orders do not have it.
      price: Number,
    },
  ],
  // Copied from the restaurant at checkout, so later changes do not rewrite old orders.
  deliveryPrice: Number,
  estimatedDeliveryTime: Number,
  totalAmount: Number,
  status: {
    type: String,
    enum: ORDER_STATUSES,
  },
  statusHistory: [statusChangeSchema],
  // Kept on the order, so there can only be one review per order.
  review: reviewSchema,
  createdAt: { type: Date, default: Date.now },
});

const Order = mongoose.model("Order", orderSchema);
export default Order;
