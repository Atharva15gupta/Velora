import { prisma } from "@workspace/db";
import { startOfMonth } from "date-fns";

/**
 * Customers counted toward the monthly plan limit. Only customers who shared
 * their name and email count, so anonymous visitors (or someone scripting the
 * public start endpoint) can't use up a workspace's quota.
 */
export async function getCustomersCount(workspaceId: string){
  const monthStart = startOfMonth(new Date());

  const [count, workspace] = await Promise.all([
    prisma.customer.count({
      where: {
        workspaceId,
        createdAt: { gte: monthStart },
        name: { not: null },
        email: { not: null },
      },
    }),
    prisma.workspace.findUniqueOrThrow({
      where: { id: workspaceId },
      select: { plan: true },
    }),
  ]);

  return { count, plan: workspace.plan };

}
