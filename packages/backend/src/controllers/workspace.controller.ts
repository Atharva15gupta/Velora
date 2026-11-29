import { prisma } from "@workspace/db";
import { Request, Response } from "express";
import { createCollection } from "../utils/file-processing/createCollection";
import { getActiveSubscription } from "../utils/subscriptions/getActiveSubscription";
import { ensureUser } from "../utils/auth/ensureUser";

export const createWorkspace = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;

    if (!userId) {
      return res.status(400).json({ message: "Unauthorized" });
    }

    const { name, website } = req.body;

    if (!name) {
      return res
        .status(400)
        .json({ message: "Company name is required" });
    }

    const existingWorkspace = await prisma.workspace.findUnique({
      where: { userId },
    });

    if (existingWorkspace) {
      return res.status(400).json({ message: "You already have a workspace" });
    }

    await ensureUser(userId);

    const subscription = await getActiveSubscription(userId);

    const newWorkspace = await prisma.workspace.create({
      data: {
        name,
        website,
        userId: userId,
        plan: subscription ? subscription.plan : "STARTER",
      },
    });

    if (newWorkspace) {
      await prisma.widgetSettings.create({
        data: {
          workspaceId: newWorkspace.id,
          brandName: newWorkspace.name,
        },
      });
      // Non-fatal: the collection is also created lazily on first use
      // (getWorkspaceVectorStore), so a Qdrant outage shouldn't block sign-up.
      await createCollection(newWorkspace.id).catch((error) =>
        console.error("Could not create Qdrant collection for new workspace:", error),
      );
      return res.status(201).json({
        message: "Workspace created successfully",
        workspace: {
          id: newWorkspace.id,
          name: newWorkspace.name,
          website: newWorkspace.website,
          plan: newWorkspace.plan,
        },
      });
    } else {
      return res.status(400).json({ message: "Failed to create workspace" });
    }
  } catch (error) {
    console.error("Error creating workspace:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const getWorkspace = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;

    if (!userId) {
      return res.status(400).json({ message: "Unauthorized" });
    }

    const workspaces = await prisma.workspace.findFirst({
      where: { userId },
    });

    if (workspaces) {
      return res.status(200).json({
        message: "Workspace fetched successfully",
        workspace: {
          id: workspaces.id,
          name: workspaces.name,
          website: workspaces.website,
          plan: workspaces.plan,
        },
      });
    } else {
      return res.status(404).json({
        message: "No workspace found for this user",
        workspace: {
        },
      });
    }
  } catch (error) {
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const updateWorkspace = async (req: Request, res: Response) => {
  try {
    const userId = req.userId;

    if (!userId) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const { name, website } = req.body;

    if (!name) {
      return res.status(400).json({ message: "Workspace name is required" });
    }

    const workspace = await prisma.workspace.findFirst({ where: { userId } });

    if (!workspace) {
      return res.status(404).json({ message: "Workspace not found" });
    }

    const updated = await prisma.workspace.update({
      where: { id: workspace.id },
      data: {
        name: name.trim(),
        ...(website !== undefined && { website: website.trim() || null }),
      },
    });

    return res.status(200).json({
      message: "Workspace updated successfully",
      workspace: {
        id: updated.id,
        name: updated.name,
        website: updated.website,
        plan: updated.plan,
      },
    });
  } catch (error) {
    console.error("Error updating workspace:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};


// Saving widget settings bumps updatedAt; a fresh workspace's settings row
// has createdAt ≈ updatedAt.
const WIDGET_CUSTOMIZED_THRESHOLD_MS = 5000;

/**
 * Which Get Started steps are actually done for this workspace, based on real
 * data rather than which dashboard pages were opened.
 */
export const getSetupStatus = async (req: Request, res: Response) => {
  try {
    const workspace = req.workspace!;

    const [resourceCount, widgetSettings, conversation, identifiedConversation] =
      await Promise.all([
        prisma.resource.count({ where: { workspaceId: workspace.id } }),
        prisma.widgetSettings.findUnique({
          where: { workspaceId: workspace.id },
          select: { createdAt: true, updatedAt: true },
        }),
        prisma.conversation.findFirst({
          where: { workspaceId: workspace.id },
          select: { id: true },
        }),
        prisma.conversation.findFirst({
          where: {
            workspaceId: workspace.id,
            customer: { name: { not: null }, email: { not: null } },
          },
          select: { id: true },
        }),
      ]);

    return res.status(200).json({
      knowledgeSourcesAdded: resourceCount > 0,
      widgetCustomized:
        !!widgetSettings &&
        widgetSettings.updatedAt.getTime() - widgetSettings.createdAt.getTime() >
          WIDGET_CUSTOMIZED_THRESHOLD_MS,
      // The widget is the only way conversations get created, so the first
      // one means it's installed somewhere.
      widgetInstalled: !!conversation,
      conversationsReceived: !!identifiedConversation,
    });
  } catch (error) {
    console.error("Error getting setup status:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};
