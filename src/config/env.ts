import { Request, Response, NextFunction } from "express";

export const REQUIRED_ENV = [
  "MONGODB_CONNECTION_STRING",
  "AUTH0_AUDIENCE",
  "AUTH0_ISSUER_BASE_URL",
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
  "FRONTEND_URL",
  "STRIPE_API_KEY",
  "STRIPE_WEBHOOK_SECRET",
] as const;

export type EnvName = (typeof REQUIRED_ENV)[number];

// The Vercel MongoDB Atlas integration provides MONGODB_URI. It wins, because the older
// variable can still point at a deleted cluster.
if (process.env.MONGODB_URI?.trim()) {
  process.env.MONGODB_CONNECTION_STRING = process.env.MONGODB_URI;
}

export const env = (name: EnvName) => (process.env[name] || "").trim();

export const missingEnv = (names: readonly EnvName[] = REQUIRED_ENV) =>
  names.filter((name) => !env(name));

// An Origin header never has a trailing slash, so drop it if one was configured.
export const frontendUrl = () => env("FRONTEND_URL").replace(/\/+$/, "");

// Answers 503 naming the missing variables, so one absent setting only affects
// the routes that need it instead of crashing the whole function at import.
export const requireEnv =
  (...names: EnvName[]) =>
  (_req: Request, res: Response, next: NextFunction) => {
    const missing = missingEnv(names);
    if (missing.length > 0) {
      const message = `Server is not configured. Missing environment variables: ${missing.join(
        ", "
      )}`;
      console.error(message);
      return res.status(503).json({ message });
    }
    next();
  };
