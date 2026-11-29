import { prisma } from "@workspace/db";
import { getQdrantClient } from "../config/qdrant";
import { deleteLangGraphThread } from "../utils/messages/deleteLangGraphThread";

/**
 * Remove a user and everything that belongs to them (called when the user is
 * deleted in Clerk). The Postgres rows are removed in one transaction; the
 * vector collection and chat threads are cleaned up best-effort afterwards.
 */
export const deleteUserData = async (userId: string) => {
  const workspaces = await prisma.workspace.findMany({
    where: { userId },
    select: { id: true },
  });
  const workspaceIds = workspaces.map((workspace) => workspace.id);

  const threads = await prisma.conversation.findMany({
    where: { workspaceId: { in: workspaceIds } },
    select: { threadId: true },
  });

  await prisma.$transaction([
    prisma.notification.deleteMany({ where: { workspaceId: { in: workspaceIds } } }),
    prisma.conversation.deleteMany({ where: { workspaceId: { in: workspaceIds } } }),
    prisma.customer.deleteMany({ where: { workspaceId: { in: workspaceIds } } }),
    prisma.resource.deleteMany({ where: { workspaceId: { in: workspaceIds } } }),
    prisma.widgetSettings.deleteMany({ where: { workspaceId: { in: workspaceIds } } }),
    prisma.workspace.deleteMany({ where: { userId } }),
    prisma.subscription.deleteMany({ where: { userId } }),
    prisma.user.deleteMany({ where: { id: userId } }),
  ]);

  for (const workspaceId of workspaceIds) {
    try {
      const client = await getQdrantClient();
      await client.deleteCollection(workspaceId);
    } catch (error) {
      console.error(`Could not delete Qdrant collection ${workspaceId}:`, error);
    }
  }

  for (const { threadId } of threads) {
    await deleteLangGraphThread(threadId).catch((error) =>
      console.error(`Could not delete chat thread ${threadId}:`, error),
    );
  }
};
