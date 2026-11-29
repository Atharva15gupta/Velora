import { prisma } from "@workspace/db";
import { getAuth } from "@clerk/express";
import { NextFunction, Request, Response } from "express";
import {
  WIDGET_SESSION_HEADER,
  verifyWidgetSessionToken,
} from "../utils/widget/sessionToken";

declare global {
  namespace Express {
    interface Request {
      widgetCustomerId?: string;
    }
  }
}

const readSessionToken = (req: Request) => {
  const header = req.headers[WIDGET_SESSION_HEADER];
  if (typeof header === "string" && header) return header;
  // EventSource can't send custom headers, so the events stream passes it as a query param.
  const query = req.query.session;
  return typeof query === "string" ? query : undefined;
};

/**
 * For widget-facing conversation routes. Requires `requireWorkspacePublic`
 * first. Verifies the widget session token and that the conversation in the
 * URL belongs to that customer in this workspace.
 */
export const requireWidgetSession = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const workspace = req.workspace!;
    const { conversationId } = req.params;

    const customerId = verifyWidgetSessionToken(
      workspace.id,
      readSessionToken(req),
    );
    if (!customerId) {
      return res.status(401).json({ message: "Invalid or missing widget session" });
    }

    if (conversationId) {
      const conversation = await prisma.conversation.findFirst({
        where: { id: conversationId, workspaceId: workspace.id, customerId },
        select: { id: true },
      });
      if (!conversation) {
        return res.status(404).json({ message: "Conversation not found" });
      }
    }

    req.widgetCustomerId = customerId;
    next();
  } catch (error) {
    console.error("Widget session check failed:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

/**
 * For the conversation events stream, which both the widget and the dashboard
 * subscribe to. Allows the signed-in workspace owner (Clerk token) or the
 * widget customer who owns the conversation.
 */
export const requireDashboardOrWidgetSession = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const auth = getAuth(req);
    if (auth?.userId && req.workspace?.userId === auth.userId) {
      const { conversationId } = req.params;
      const conversation = await prisma.conversation.findFirst({
        where: { id: conversationId, workspaceId: req.workspace.id },
        select: { id: true },
      });
      if (!conversation) {
        return res.status(404).json({ message: "Conversation not found" });
      }
      return next();
    }
  } catch {
    // Not a dashboard request; fall through to the widget session check.
  }

  return requireWidgetSession(req, res, next);
};
