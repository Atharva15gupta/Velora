import { Request, Response } from "express";
import { prisma } from "@workspace/db";
import Razorpay from "razorpay";
import { getActiveSubscription } from "../utils/subscriptions/getActiveSubscription";

const PLANS = ["STARTER", "PRO"] as const;
type Plan = (typeof PLANS)[number];

const getRazorpay = () =>
  new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID!,
    key_secret: process.env.RAZORPAY_KEY_SECRET!,
  });

const formatDate = (date: Date) =>
  date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export const createCheckoutSession = async (req: Request, res: Response) => {
  try {
    const { plan } = req.body ?? {};
    const userId = req.userId;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    if (!PLANS.includes(plan)) {
      return res.status(400).json({ error: "Unknown plan." });
    }

    // Starting a second Razorpay subscription would bill the customer twice.
    const existing = await getActiveSubscription(userId);
    if (existing) {
      return res.status(409).json({
        error:
          existing.status === "CANCELLED"
            ? `Your current plan stays active until ${formatDate(existing.endsAt)}. You can subscribe again after that.`
            : "You already have an active subscription.",
      });
    }

    const planId =
      (plan as Plan) === "STARTER"
        ? process.env.RAZORPAY_STARTER_PLAN_ID
        : process.env.RAZORPAY_PRO_PLAN_ID;

    if (!planId) {
      return res.status(400).json({ error: "Invalid plan or missing environment variables." });
    }

    const subscription = await getRazorpay().subscriptions.create({
      plan_id: planId as string,
      customer_notify: 1,
      total_count: 120, // E.g., 10 years of monthly billing
      notes: {
        userId,
        plan,
      },
    });

    return res.json({
      subscriptionId: subscription.id,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Checkout failed" });
  }
};

/**
 * Cancel at the end of the current billing period. The customer keeps access
 * until `endsAt`; Razorpay stops future charges and sends
 * `subscription.cancelled` when the period ends.
 */
export const cancelSubscription = async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const subscription = await prisma.subscription.findFirst({
      where: { userId, status: "ACTIVE" },
    });

    if (!subscription) {
      return res.status(404).json({ error: "No active subscription to cancel." });
    }
    if (!subscription.razorpaySubscriptionId) {
      return res.status(400).json({
        error: "This subscription isn't linked to Razorpay, so it can't be cancelled here. Please contact support.",
      });
    }

    try {
      await getRazorpay().subscriptions.cancel(subscription.razorpaySubscriptionId, true);
    } catch (error) {
      const description = (error as { error?: { description?: string } })?.error?.description;
      console.error("Razorpay cancel failed:", error);
      return res.status(400).json({
        error: description ?? "Razorpay couldn't cancel this subscription. Please try again.",
      });
    }

    const updated = await prisma.subscription.update({
      where: { id: subscription.id },
      data: { status: "CANCELLED" },
    });

    return res.status(200).json(updated);
  } catch (error) {
    console.error("Failed to cancel subscription", error);
    return res.status(500).json({ error: "Failed to cancel subscription" });
  }
};

export const syncSubscription = async (req: Request, res: Response) => {
  // With Clerk, frontend handles its own session. Just return success.
  return res.status(200).json({ success: true });
};

export const getSuscriptionDetails = async (req: Request, res: Response) => {
  try {
    const userId = req.userId!;
    const subscription =  await prisma.subscription.findFirst({
      where: {
        userId,
      },
    });
  
    return res.status(200).json(subscription);
  } catch (error) {
    console.error("Failed to get subscription details", error);
    return res.status(500).json({ error: "Failed to get subscription details" });
  }
}
