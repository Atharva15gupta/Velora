import { Request, Response } from "express";
import { prisma } from "@workspace/db";
import { getChatbot } from "../config/langgraph";
import { BaseMessage } from "@langchain/core/messages";
import { simplifyMessage } from "../utils/messages/simplifyMessages";
import { appendHumanMessage } from "../utils/messages/appendHumanMessage";
import { publishConversationEvent } from "../services/conversationEvents.service";
import { MAX_WIDGET_MESSAGE_LENGTH } from "../constants/limits";
import { replyToWidgetMessage } from "../services/widgetReply.service";

const isDefined = <T>(value: T | null | undefined): value is T => value != null;

type ValidatedWidgetMessage =
  | { ok: true; message: string; conversation: { id: string; threadId: string; status: string } }
  | { ok: false; status: number; body: Record<string, string> };

/** Shared checks for the regular and streaming widget message endpoints. */
const validateWidgetMessage = async (
  req: Request,
): Promise<ValidatedWidgetMessage> => {
  const workspace = req.workspace!;
  const { conversationId } = req.params;
  const { message } = req.body ?? {};

  if (!conversationId) {
    return { ok: false, status: 400, body: { message: "Conversation ID is required" } };
  }
  if (typeof message !== "string" || !message.trim()) {
    return { ok: false, status: 400, body: { message: "Message content is required" } };
  }
  if (message.length > MAX_WIDGET_MESSAGE_LENGTH) {
    return {
      ok: false,
      status: 400,
      body: { message: `Message is too long (max ${MAX_WIDGET_MESSAGE_LENGTH} characters)` },
    };
  }

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
  });

  if (!conversation || conversation.workspaceId !== workspace.id) {
    return {
      ok: false,
      status: 404,
      body: { message: "Conversation not found in this workspace" },
    };
  }

  const customer = await prisma.customer.findUnique({
    where: { id: conversation.customerId, workspaceId: workspace.id },
  });

  if (customer?.expiresAt && customer.expiresAt < new Date()) {
    return {
      ok: false,
      status: 403,
      body: { message: "Customer session has expired", status: "expired" },
    };
  }

  return { ok: true, message, conversation };
};

export const createMessage = async (req: Request, res: Response) => {
  try {
    const validated = await validateWidgetMessage(req);
    if (!validated.ok) {
      return res.status(validated.status).json(validated.body);
    }

    const result = await replyToWidgetMessage({
      workspaceId: req.workspace!.id,
      conversation: validated.conversation,
      message: validated.message,
    });

    return res.status(201).json({
      message:
        result.status === "human_takeover"
          ? "Message saved for human support"
          : "Message processed",
      reply: result.reply,
      status: result.status,
    });
  } catch (error) {
    console.error("Error processing message:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

/**
 * Same as createMessage, but streams the AI's reply as Server-Sent Events:
 * `token` events carry text as it's written, then one `done` event carries
 * the final saved reply and status ({ reply, status }), or `error`.
 */
export const streamMessage = async (req: Request, res: Response) => {
  let validated: ValidatedWidgetMessage;
  try {
    validated = await validateWidgetMessage(req);
  } catch (error) {
    console.error("Error validating streamed message:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
  if (!validated.ok) {
    return res.status(validated.status).json(validated.body);
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  // Stop proxies (e.g. Nginx) from buffering the stream.
  res.setHeader("X-Accel-Buffering", "no");
  res.status(200);
  res.flushHeaders?.();

  const send = (event: string, data: unknown) => {
    if (!res.writableEnded) {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    }
  };

  try {
    const result = await replyToWidgetMessage({
      workspaceId: req.workspace!.id,
      conversation: validated.conversation,
      message: validated.message,
      onToken: (text) => send("token", { text }),
    });
    send("done", { reply: result.reply, status: result.status });
  } catch (error) {
    console.error("Error streaming message:", error);
    send("error", { message: "Internal server error" });
  } finally {
    res.end();
  }
};

export const getConversationMessagesWithIdentityCheck = async (
  req: Request,
  res: Response,
) => {
  try {
    const workspace = req.workspace!;
    const { conversationId } = req.params;

    if (!conversationId) {
      return res.status(400).json({ message: "Conversation ID is required" });
    }

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { customer: true },
    });

    if (!conversation || conversation.workspaceId !== workspace.id) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    const chatbot = await getChatbot();

    const snapshot = await chatbot.getState({
      configurable: {
        thread_id: conversation.threadId,
        workspaceId: workspace.id,
        conversationId,
      },
    });

    const values = snapshot.values as { messages: BaseMessage[] };
    const all = values.messages ?? [];

    let messages = all
      .map((m) => {
        const simplified = simplifyMessage(m);
        return (
          simplified && {
            ...simplified,
            createdAt: m.additional_kwargs?.timestamp ?? null,
          }
        );
      })
      .filter(isDefined);

    const isIdentified =
      !!conversation.customer?.name && !!conversation.customer?.email;

    if (!isIdentified) {
      messages = messages.filter((m) => m.from === "user");
    }

    return res.json({ messages, isIdentified, status: conversation.status });
  } catch (error) {
    console.error("Error fetching conversation messages:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const getLastMessage = async (req: Request, res: Response) => {
  try {
    const workspace = req.workspace!;
    const { conversationId } = req.params;

    if (!conversationId) {
      return res.status(400).json({ message: "Conversation ID is required" });
    }

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { customer: true },
    });

    if (!conversation || conversation.workspaceId !== workspace.id) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    const chatbot = await getChatbot();

    const snapshot = await chatbot.getState({
      configurable: {
        thread_id: conversation.threadId,
        workspaceId: workspace.id,
        conversationId,
      },
    });

    const values = snapshot.values as { messages?: BaseMessage[] };
    const all = values.messages ?? [];

    let messages = all
      .map((m) => {
        const simplified = simplifyMessage(m);
        return (
          simplified && {
            ...simplified,
            createdAt: (m as any).additional_kwargs?.timestamp ?? null,
          }
        );
      })
      .filter(isDefined);

    const isIdentified =
      !!conversation.customer?.name && !!conversation.customer?.email;

    if (!isIdentified) {
      messages = messages.filter((m) => m.from === "user");
    }

    const lastMessage = messages.length ? messages[messages.length - 1] : null;

    return res.json({
      lastMessage: lastMessage?.content,
      lastMessageAt: lastMessage?.createdAt,
    });
  } catch (error) {
    console.error("Error fetching last message:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const getAllMessages = async (req: Request, res: Response) => {
  try {
    const { workspaceId, conversationId } = req.params;
    if (!workspaceId || !conversationId) {
      return res
        .status(400)
        .json({ message: "Workspace ID and Conversation ID are required" });
    }

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
    });

    if (!conversation || conversation.workspaceId !== workspaceId) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    const chatbot = await getChatbot();

    const snapshot = await chatbot.getState({
      configurable: {
        thread_id: conversation.threadId,
        workspaceId,
        conversationId,
      },
    });

    const values = snapshot.values as { messages?: BaseMessage[] };
    const all = values.messages ?? [];
    const messages = all
      .map((m) => {
        const simplified = simplifyMessage(m);
        return (
          simplified && {
            ...simplified,
            createdAt: m.additional_kwargs?.timestamp ?? null,
          }
        );
      })
      .filter(isDefined);

    return res.json({ messages });
  } catch (error) {
    console.error("Error fetching all messages:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const sendHumanReply = async (req: Request, res: Response) => {
  try {
    const workspace = req.workspace!;
    const { conversationId } = req.params;
    const { message } = req.body;

    if (!conversationId) {
      return res.status(400).json({ message: "Conversation ID is required" });
    }

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({ message: "Message content is required" });
    }

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
    });

    if (!conversation || conversation.workspaceId !== workspace.id) {
      return res
        .status(404)
        .json({ message: "Conversation not found in this workspace" });
    }

    await appendHumanMessage({
      conversation: {
        threadId: conversation.threadId,
        workspaceId: conversation.workspaceId,
        conversationId: conversation.id,
      },
      content: message.trim(),
    });
    publishConversationEvent({ type: "message", conversationId });

    return res.json({
      success: true,
      message: "Human message saved to conversation",
    });
  } catch (error) {
    console.error("Error sending human reply:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};
