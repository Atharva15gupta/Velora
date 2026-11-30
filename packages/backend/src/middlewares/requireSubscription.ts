import { NextFunction, Request, Response } from "express";
import { getActiveSubscription } from "../utils/subscriptions/getActiveSubscription";

interface Subscription {
  id: string;
  userId: string;
  plan: string;
  status: string;
  startedAt: Date;
  endsAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

declare global {
  namespace Express {
    interface Request {
      subscription?: Subscription;
    }
  }
}

export const requireActiveSubscription = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const subscription = await getActiveSubscription(req.userId!);

    if (!subscription) {
      return res.status(403).json({
        message: "Active subscription required",
        code: "NO_SUBSCRIPTION",
      });
    }

    req.subscription = subscription;
    next();
  } catch (err) {
    console.error("Subscription check error:", err);
    return res.status(500).json({ message: "Subscription check failed" });
  }
};
