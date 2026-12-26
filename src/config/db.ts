import mongoose from "mongoose";
import { Request, Response, NextFunction } from "express";
import { env } from "./env";

// Kept for the lifetime of the function instance so warm requests share a pool.
let connection: Promise<typeof mongoose> | null = null;

const connectToDatabase = () => {
  if (!connection) {
    connection = mongoose
      .connect(env("MONGODB_CONNECTION_STRING"), {
        serverSelectionTimeoutMS: 8000,
        maxPoolSize: 10,
      })
      .catch((error) => {
        // Let the next request retry instead of caching the failure.
        connection = null;
        throw error;
      });
  }
  return connection;
};

export const requireDatabase = async (
  _req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    await connectToDatabase();
  } catch (error) {
    console.error("Database connection error:", error);
    return res.status(503).json({ message: "Database is unavailable" });
  }
  next();
};

// requireDatabase only proves the first connection worked; this proves the
// database still answers.
export const pingDatabase = async (
  _req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    await mongoose.connection.db?.admin().ping();
  } catch (error) {
    console.error("Database ping failed:", error);
    return res.status(503).json({ message: "Database is unavailable" });
  }
  next();
};
