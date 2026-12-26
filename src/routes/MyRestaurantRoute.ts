import express, { Request, Response, NextFunction } from "express";
import multer from "multer";
import MyRestaurantController from "../controllers/MyRestaurantController";
import { jwtCheck, jwtParse } from "../middleware/auth";
import { validateMyRestaurantRequest } from "../middleware/validation";
import { requireEnv } from "../config/env";

const router = express.Router();

const storage = multer.memoryStorage();
const upload = multer({
  storage: storage,
  limits: {
    // Vercel rejects request bodies over 4.5 MB, so leave room for the fields.
    fileSize: 4 * 1024 * 1024, //4mb
  },
});

const requireCloudinary = requireEnv(
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET"
);

const requireCloudinaryForImage = (
  req: Request,
  res: Response,
  next: NextFunction
) => (req.file ? requireCloudinary(req, res, next) : next());

router.get(
  "/order",
  jwtCheck,
  jwtParse,
  MyRestaurantController.getMyRestaurantOrders
);

router.patch(
  "/order/:orderId/status",
  jwtCheck,
  jwtParse,
  MyRestaurantController.updateOrderStatus
);

router.get(
  "/stats",
  jwtCheck,
  jwtParse,
  MyRestaurantController.getMyRestaurantStats
);

router.get("/", jwtCheck, jwtParse, MyRestaurantController.getMyRestaurant);

router.post(
  "/",
  jwtCheck,
  jwtParse,
  upload.single("imageFile"),
  requireCloudinaryForImage,
  validateMyRestaurantRequest,
  MyRestaurantController.createMyRestaurant
);

router.put(
  "/",
  jwtCheck,
  jwtParse,
  upload.single("imageFile"),
  requireCloudinaryForImage,
  validateMyRestaurantRequest,
  MyRestaurantController.updateMyRestaurant
);

export default router;
