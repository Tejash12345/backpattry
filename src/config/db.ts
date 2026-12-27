import mongoose from "mongoose";
import { Request, Response, NextFunction } from "express";
import { env } from "./env";

// One Atlas cluster can serve several apps, so a connection string without a database
// name gets this app's own database instead of the shared default ("test").
const dbOptions = (uri: string) =>
  /^mongodb(\+srv)?:\/\/[^/]+\/[^?]+/.test(uri) ? {} : { dbName: "purepattry" };

// Kept for the lifetime of the function instance so warm requests share a pool.
let connection: Promise<typeof mongoose> | null = null;

export const connectToDatabase = () => {
  if (!connection) {
    const uri = env("MONGODB_CONNECTION_STRING");
    connection = mongoose
      .connect(uri, {
        ...dbOptions(uri),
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
