import { prisma } from "@workspace/db";

/**
 * Statuses that still grant access until `endsAt`. A CANCELLED subscription
 * was cancelled at the end of its billing period, so the customer keeps what
 * they paid for until then.
 */
export const PAID_ACCESS_STATUSES = ["ACTIVE", "CANCELLED"] as const;

/** The user's subscription if it currently grants access, else null. */
export const getActiveSubscription = async (userId: string) => {
  return prisma.subscription.findFirst({
    where: {
      userId,
      status: { in: [...PAID_ACCESS_STATUSES] },
      endsAt: { gt: new Date() },
    },
  });
}
