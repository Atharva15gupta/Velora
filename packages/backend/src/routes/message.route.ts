import { Router } from "express";
import {
  createMessage,
  getAllMessages,
  getConversationMessagesWithIdentityCheck,
  getLastMessage,
  sendHumanReply,
  streamMessage,
} from "../controllers/message.controller";
import {
  requireWorkspaceAccess,
  requireWorkspacePublic,
} from "../middlewares/requireWorkspace";
import { verifyAuth } from "../middlewares/auth.middleware";
import {
  requireDashboardOrWidgetSession,
  requireWidgetSession,
} from "../middlewares/requireWidgetSession";
import {
  widgetMessageLimiter,
  widgetReadLimiter,
} from "../middlewares/rateLimit";
import { subscribeToConversation } from "../services/conversationEvents.service";

const route: Router = Router();

// Widget-facing endpoints (require a signed widget session for this conversation)
route.post(
  "/:workspaceId/conversations/:conversationId/messages/create",
  widgetMessageLimiter,
  requireWorkspacePublic,
  requireWidgetSession,
  createMessage
);
// Streaming variant: the reply arrives as Server-Sent Events.
route.post(
  "/:workspaceId/conversations/:conversationId/messages/stream",
  widgetMessageLimiter,
  requireWorkspacePublic,
  requireWidgetSession,
  streamMessage
);
route.get(
  "/:workspaceId/conversations/:conversationId/messages",
  widgetReadLimiter,
  requireWorkspacePublic,
  requireWidgetSession,
  getConversationMessagesWithIdentityCheck
);
route.get(
  "/:workspaceId/conversations/:conversationId/messages/last",
  widgetReadLimiter,
  requireWorkspacePublic,
  requireWidgetSession,
  getLastMessage
);

// Live updates: used by both the widget (session token) and the dashboard (Clerk token)
route.get(
  "/:workspaceId/conversations/:conversationId/events",
  widgetReadLimiter,
  requireWorkspacePublic,
  requireDashboardOrWidgetSession,
  (req, res) => subscribeToConversation(req.params.conversationId!, res)
);

// Dashboard/admin endpoints
route.get(
  "/:workspaceId/conversations/:conversationId/messages/all",
  verifyAuth,
  requireWorkspaceAccess,
  getAllMessages
);
route.post(
  "/:workspaceId/conversations/:conversationId/messages/create-human",
  verifyAuth,
  requireWorkspaceAccess,
  sendHumanReply
);

export default route;
