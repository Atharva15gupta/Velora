import { tool } from "@langchain/core/tools";
import * as z from "zod";
import { getWorkspaceVectorStore } from "../utils/file-processing/workspaceVectorStore";
import { prisma } from "@workspace/db";
import { escalateConversation } from "../services/notification.service";

const NOTHING_FOUND =
  "No relevant information was found in the knowledge base for this question.";
const SEARCH_UNAVAILABLE =
  "The knowledge base could not be searched right now. Do not guess: tell the customer you couldn't look this up and offer to connect them with a human support agent.";

export const vectorSearchTool = tool(
  async ({
    query,
    workspaceId,
  }: {
    query: string;
    workspaceId?: string;
  }) => {
    try {
      if (!workspaceId) {
        return "Workspace context is missing, so the knowledge base cannot be searched right now.";
      }

      const activeResources = await prisma.resource.findMany({
        where: { workspaceId, active: true },
        select: { id: true },
      });

      if (activeResources.length === 0) {
        return NOTHING_FOUND;
      }

      const vectorStore = await getWorkspaceVectorStore(workspaceId);
      if (!vectorStore) {
        return SEARCH_UNAVAILABLE;
      }

      const activeIds = activeResources.map((resource) => resource.id);

      // Filter inside Qdrant so disabled sources never take up the top-k slots
      // (filtering afterwards could leave no results even when active
      // sources had relevant content).
      const results = await vectorStore.similaritySearch(query, 6, {
        must: [{ key: "metadata.resourceId", match: { any: activeIds } }],
      });

      const activeIdSet = new Set(activeIds);
      const filtered = results.filter(
        (d) => d.metadata?.resourceId && activeIdSet.has(d.metadata.resourceId)
      );

      if (filtered.length === 0) {
        return NOTHING_FOUND;
      }

      return filtered
        .map((doc, idx) => `Result ${idx + 1}:\n${doc.pageContent}`)
        .join("\n\n");
    } catch (e: any) {
      console.error("vectorSearchTool error:", e?.message ?? String(e));
      // Don't tell the model to fall back on general knowledge: the system
      // prompt forbids guessing, so steer it to the escalation path instead.
      return SEARCH_UNAVAILABLE;
    }
  },
  {
    name: "search_tool",
    description: "Search company knowledge base for relevant information",
    schema: z.object({
      query: z.string().describe("Search query text"),
      workspaceId: z.string().optional(),
    }),
  }
);

export const escalateConversationTool = tool(
  async ({
    conversationId,
    workspaceId,
  }: {
    conversationId?: string;
    workspaceId?: string;
  }) => {
    if (!workspaceId || !conversationId) {
      return "Conversation context is missing, so this chat could not be escalated.";
    }

    await escalateConversation(workspaceId, conversationId);

    return "Conversation has been escalated to a human agent.";
  },
  {
    name: "escalate_conversation",
    description:
      "Escalate the conversation to a human agent when the user asks for human help or is unhappy.",
    schema: z.object({
      workspaceId: z.string().optional(),
      conversationId: z.string().optional(),
    }),
  }
);

export const resolveConversationTool = tool(
  async ({ conversationId }: { conversationId?: string }) => {
    if (!conversationId) {
      return "Conversation context is missing, so this chat could not be resolved.";
    }

    await prisma.conversation.update({
      where: { id: conversationId },
      data: { status: "resolved" },
    });

    return "Conversation has been marked as resolved.";
  },
  {
    name: "resolve_conversation",
    description:
      "Mark the conversation as resolved when the user confirms their issue is solved.",
    schema: z.object({
      conversationId: z.string().optional(),
    }),
  }
);

export const toolsByName = {
  search_tool: vectorSearchTool,
  escalate_conversation: escalateConversationTool,
  resolve_conversation: resolveConversationTool,
};
