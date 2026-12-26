import express from "express";
import MyUserController from "../controllers/MyUserController";
import { jwtCheck, jwtParse } from "../middleware/auth";
import { validateMyUserRequest } from "../middleware/validation";

const router = express.Router();

// /api/my/user
router.get("/", jwtCheck, jwtParse, MyUserController.getCurrentUser);
router.post("/", jwtCheck, MyUserController.createCurrentUser);
router.put(
  "/",
  jwtCheck,
  jwtParse,
  validateMyUserRequest,
  MyUserController.updateCurrentUser
);

router.get(
  "/favourites",
  jwtCheck,
  jwtParse,
  MyUserController.getMyFavourites
);
router.put(
  "/favourites/:restaurantId",
  jwtCheck,
  jwtParse,
  MyUserController.addFavourite
);
router.delete(
  "/favourites/:restaurantId",
  jwtCheck,
  jwtParse,
  MyUserController.removeFavourite
);

export default router;
