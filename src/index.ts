import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import "dotenv/config";
import multer from "multer";
import myUserRoute from "./routes/MyUserRoute";
import { v2 as cloudinary } from "cloudinary";
import myRestaurantRoute from "./routes/MyRestaurantRoute";
import restaurantRoute from "./routes/RestaurantRoute";
import orderRoute from "./routes/OrderRoute";
import aiRoute from "./routes/AiRoute";
import { env, frontendUrl, missingEnv, requireEnv } from "./config/env";
import { pingDatabase, requireDatabase } from "./config/db";

cloudinary.config({
  cloud_name: env("CLOUDINARY_CLOUD_NAME"),
  api_key: env("CLOUDINARY_API_KEY"),
  api_secret: env("CLOUDINARY_API_SECRET"),
});

const app = express();

// Only the deployed frontend may call the API from a browser.
app.use(cors({ origin: frontendUrl() || false }));

// Stripe signs the exact bytes it sent, so this must run before express.json().
app.use("/api/order/checkout/webhook", express.raw({ type: "*/*" }));

app.use(express.json());

app.get("/", (_req: Request, res: Response) => {
  res.json({ message: "PurePattry API" });
});

app.get(
  "/health",
  (_req: Request, res: Response, next: NextFunction) => {
    const missing = missingEnv();
    if (missing.length > 0) {
      return res
        .status(503)
        .json({ message: "missing configuration", missingEnv: missing });
    }
    next();
  },
  requireDatabase,
  pingDatabase,
  (_req: Request, res: Response) => {
    res.json({ message: "health OK!" });
  }
);

app.use("/api", requireEnv("MONGODB_CONNECTION_STRING"), requireDatabase);

app.use("/api/my/user", myUserRoute);
app.use("/api/my/restaurant", myRestaurantRoute);
app.use("/api/restaurant", restaurantRoute);
app.use("/api/order", orderRoute);
app.use("/api/ai", aiRoute);

app.use((_req: Request, res: Response) => {
  res.status(404).json({ message: "Not found" });
});

app.use((error: any, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    return next(error);
  }
  if (error instanceof multer.MulterError) {
    const tooLarge = error.code === "LIMIT_FILE_SIZE";
    return res.status(tooLarge ? 413 : 400).json({
      message: tooLarge ? "Image must be 4 MB or smaller" : error.message,
    });
  }
  // Set by express-oauth2-jwt-bearer (401/403) and the body parsers (400/413).
  const status = error.status || error.statusCode || 500;
  if (status >= 500) {
    console.error(error);
  }
  if (error.headers) {
    res.set(error.headers);
  }
  res
    .status(status)
    .json({ message: status >= 500 ? "Something went wrong" : error.message });
});

// Vercel imports the exported app; a port is only needed when running locally.
if (!process.env.VERCEL) {
  const port = Number(process.env.PORT) || 7000;
  app.listen(port, () => {
    console.log(`server started on localhost:${port}`);
  });
}

export default app;
