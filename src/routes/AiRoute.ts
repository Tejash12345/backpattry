import express from "express";
import AiController from "../controllers/AiController";
import { jwtCheck, jwtParse } from "../middleware/auth";
import { validateSuggestionRequest } from "../middleware/validation";

const router = express.Router();

// /api/ai
router.get("/", AiController.getAiStatus);
router.post(
  "/suggest-dishes",
  jwtCheck,
  jwtParse,
  validateSuggestionRequest,
  AiController.suggestDishes
);

export default router;
