import express from "express";
import { param } from "express-validator";
import RestaurantController from "../controllers/RestaurantController";
import ReviewController from "../controllers/ReviewController";

const router = express.Router();

// Before /:restaurantId, which would match it too.
router.get("/cities", RestaurantController.getCities);

router.get(
  "/:restaurantId",
  param("restaurantId")
    .isString()
    .trim()
    .notEmpty()
    .withMessage("RestaurantId paramenter must be a valid string"),
  RestaurantController.getRestaurant
);

router.get(
  "/search/:city",
  param("city")
    .isString()
    .trim()
    .notEmpty()
    .withMessage("City paramenter must be a valid string"),
  RestaurantController.searchRestaurant
);

router.get("/:restaurantId/reviews", ReviewController.getRestaurantReviews);

export default router;
