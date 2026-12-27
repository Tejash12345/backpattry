import express from "express";
import { jwtCheck, jwtParse } from "../middleware/auth";
import OrderController from "../controllers/OrderController";
import ReviewController from "../controllers/ReviewController";
import { validateReviewRequest } from "../middleware/validation";
import { requireEnv } from "../config/env";

const router = express.Router();

router.get("/", jwtCheck, jwtParse, OrderController.getMyOrders);

router.post(
  "/checkout/create-checkout-session",
  jwtCheck,
  jwtParse,
  requireEnv("STRIPE_API_KEY", "FRONTEND_URL"),
  OrderController.createCheckoutSession
);

router.post(
  "/checkout/confirm",
  jwtCheck,
  jwtParse,
  requireEnv("STRIPE_API_KEY"),
  OrderController.confirmPayment
);

router.post(
  "/checkout/webhook",
  requireEnv("STRIPE_API_KEY", "STRIPE_WEBHOOK_SECRET"),
  OrderController.stripeWebhookHandler
);

router.put(
  "/:orderId/review",
  jwtCheck,
  jwtParse,
  validateReviewRequest,
  ReviewController.saveReview
);

export default router;
