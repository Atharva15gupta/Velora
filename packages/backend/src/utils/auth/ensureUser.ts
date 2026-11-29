import { clerkClient } from "@clerk/express";
import { prisma } from "@workspace/db";

/**
 * Users are normally created by the Clerk `user.created` webhook. A brand-new
 * user can reach the dashboard before that webhook arrives (or the webhook may
 * not be configured), so create the row from Clerk on demand.
 */
export const ensureUser = async (userId: string) => {
  const existing = await prisma.user.findUnique({ where: { id: userId } });
  if (existing) return existing;

  const clerkUser = await clerkClient.users.getUser(userId);
  const email =
    clerkUser.primaryEmailAddress?.emailAddress ??
    clerkUser.emailAddresses[0]?.emailAddress;

  if (!email) {
    throw new Error(`Clerk user ${userId} has no email address`);
  }

  return prisma.user.upsert({
    where: { id: userId },
    update: {},
    create: {
      id: userId,
      email,
      firstName: clerkUser.firstName ?? "",
      lastName: clerkUser.lastName ?? "",
    },
  });
};
