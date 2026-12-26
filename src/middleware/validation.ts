import { body, validationResult } from "express-validator";
import { Request, Response, NextFunction } from "express";

// Prices are stored in the smallest currency unit and Stripe only accepts
// integers, so clear float noise such as 110.00000000000001.
const toWholeUnits = (value: string) => Math.round(Number(value));

const handleValidationErrors = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }
  next();
};

export const validateMyUserRequest = [
  body("name").isString().notEmpty().withMessage("Name must be a string"),
  body("addressLine1")
    .isString()
    .notEmpty()
    .withMessage("AddressLine1 must be a string"),
  body("city").isString().notEmpty().withMessage("City must be a string"),
  body("country").isString().notEmpty().withMessage("Country must be a string"),
  handleValidationErrors,
];

export const validateReviewRequest = [
  body("rating")
    .isInt({ min: 1, max: 5 })
    .withMessage("Rating must be a whole number from 1 to 5")
    .toInt(),
  body("comment")
    .optional()
    .isString()
    .trim()
    .isLength({ max: 500 })
    .withMessage("Review must be 500 characters or shorter"),
  handleValidationErrors,
];

export const validateSuggestionRequest = [
  body("restaurantId").isString().withMessage("RestaurantId must be a string"),
  body("request")
    .isString()
    .trim()
    .isLength({ min: 3, max: 300 })
    .withMessage("Write between 3 and 300 characters"),
  handleValidationErrors,
];

export const validateMyRestaurantRequest = [
  body("restaurantName").notEmpty().withMessage("Restaurant name is required"),
  body("city").notEmpty().withMessage("City is required"),
  body("country").notEmpty().withMessage("Country is required"),
  body("deliveryPrice")
    .isFloat({ min: 0 })
    .withMessage("Delivery price must be a positive number")
    .customSanitizer(toWholeUnits),
  body("estimatedDeliveryTime")
    .isInt({ min: 0 })
    .withMessage("Estimated delivery time must be a postivie integar"),
  body("cuisines")
    .isArray()
    .withMessage("Cuisines must be an array")
    .not()
    .isEmpty()
    .withMessage("Cuisines array cannot be empty"),
  body("menuItems").isArray().withMessage("Menu items must be an array"),
  body("menuItems.*.name").notEmpty().withMessage("Menu item name is required"),
  body("menuItems.*.price")
    .isFloat({ min: 0 })
    .withMessage("Menu item price is required and must be a postive number")
    .customSanitizer(toWholeUnits),
  handleValidationErrors,
];
