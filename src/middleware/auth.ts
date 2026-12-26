import { auth } from "express-oauth2-jwt-bearer";
import { Request, Response, NextFunction, RequestHandler } from "express";
import User from "../models/user";
import { env, requireEnv } from "../config/env";

declare global {
  namespace Express {
    interface Request {
      userId: string;
      auth0Id: string;
    }
  }
}

// auth() throws when its settings are missing, so build it on first use.
let verifyToken: RequestHandler | undefined;

export const jwtCheck: RequestHandler[] = [
  requireEnv("AUTH0_AUDIENCE", "AUTH0_ISSUER_BASE_URL"),
  (req, res, next) => {
    verifyToken ??= auth({
      audience: env("AUTH0_AUDIENCE"),
      issuerBaseURL: env("AUTH0_ISSUER_BASE_URL"),
      tokenSigningAlg: "RS256",
    });
    return verifyToken(req, res, next);
  },
];

// Runs after jwtCheck, so req.auth holds the verified token.
export const jwtParse = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const auth0Id = req.auth?.payload.sub;

  if (!auth0Id) {
    return res.sendStatus(401);
  }

  try {
    const user = await User.findOne({ auth0Id });

    if (!user) {
      return res.sendStatus(401);
    }

    req.auth0Id = auth0Id;
    req.userId = user._id.toString();
    next();
  } catch (error) {
    next(error);
  }
};
