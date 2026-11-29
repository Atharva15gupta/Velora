import { prisma } from "@workspace/db";
import { Request, Response } from "express";
import { getChatbot } from "../config/langgraph";
import { BaseMessage } from "langchain";
import { getMetadata } from "../utils/widget/getMetadata";
import { randomUUID } from "crypto";
import {
  WIDGET_SESSION_HEADER,
  verifyWidgetSessionToken,
} from "../utils/widget/sessionToken";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SESSION_DURATION_MS = 48 * 60 * 60 * 1000; // 48 hours in milliseconds
const SESSION_EXTENSION_MS = 24 * 60 * 60 * 1000; // 24 hours in milliseconds
const BRAND_BLUE = "#406AAF";
const LEGACY_THEME_COLOR = "#047857";

const normalizeThemeColor = (value?: string | null) => {
  if (!value) return undefined;
  return value.trim().toLowerCase() === LEGACY_THEME_COLOR ? BRAND_BLUE : value;
};

export const initWidget = async (req: Request, res: Response) => {
  try {
    const workspace = req.workspace!;
    const sessionToken = req.headers[WIDGET_SESSION_HEADER];
    const customerId = verifyWidgetSessionToken(workspace.id, sessionToken);

    if (!workspace.id) {
      return res.status(400).json({ message: "Workspace ID is required" });
    }

    const widgetSettings = await prisma.widgetSettings.findUnique({
      where: { workspaceId: workspace.id },
    });

    const workspaceDetails = {
      id: workspace.id,
      brandName: widgetSettings?.brandName ?? workspace.name,
      companyLogoUrl: widgetSettings?.companyLogoUrl ?? null,
      greetMessage: widgetSettings?.greetMessage ?? null,
      themeMode: widgetSettings?.themeMode ?? null,
      gradientFrom: widgetSettings?.gradientFrom ?? null,
      themeColor: normalizeThemeColor(widgetSettings?.themeColor) ?? null,
      defaultSuggestions: widgetSettings?.defaultSuggestions ?? null,
      whatsNewSection: widgetSettings?.whatsNewSection ?? null,
      featuredArticlesSection: widgetSettings?.featuredArticlesSection ?? null,
    };

    if (!customerId) {
      return res.status(200).json({
        message: "Widget initialized successfully",
        workspace: workspaceDetails,
        session: {
          active: false,
          reason: sessionToken ? "invalid_session" : "no_customer",
        },
      });
    }

    const customer = await prisma.customer.findUnique({
      where: { id: customerId, workspaceId: workspace.id },
    });

    if (!customer) {
      return res.status(200).json({
        message: "Customer not found",
        workspace: workspaceDetails,
        session: { active: false, reason: "customer_not_found" },
      });
    }

    const now = new Date();
    const expired = !customer.expiresAt || customer.expiresAt < now;
    if (expired) {
      return res.status(200).json({
        message: "Session expired",
        workspace: workspaceDetails,
        session: { active: false, reason: "session_expired" },
      });
    }

    const newExpiry = Date.now() + SESSION_EXTENSION_MS;
    await prisma.customer.update({
      where: { id: customer.id },
      data: { expiresAt: new Date(newExpiry) },
    });

    return res.json({
      workspace: workspaceDetails,
      session: {
        active: true,
        customerId: customer.id,
      },
    });
  } catch (error) {
    console.error("Error initializing widget:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

export const identifyCustomer = async (req: Request, res: Response) => {
  try {
    const workspace = req.workspace!;

    // The customer comes from the verified widget session, never from the body.
    const customerId = req.widgetCustomerId!;
    const { name, email, conversationId, metadata } = req.body;

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      !name.trim() ||
      !email.trim()
    ) {
      return res.status(400).json({ message: "Name and email are required" });
    }
    if (name.length > 200 || email.length > 320 || !EMAIL_PATTERN.test(email.trim())) {
      return res.status(400).json({ message: "Please enter a valid name and email" });
    }
    if (typeof conversationId !== "string" || !conversationId) {
      return res.status(400).json({ message: "Conversation ID is required" });
    }

    const [customer, conversation] = await Promise.all([
      prisma.customer.findFirst({
        where: { id: customerId, workspaceId: workspace.id },
      }),
      prisma.conversation.findFirst({
        where: { id: conversationId, workspaceId: workspace.id, customerId },
      }),
    ]);

    if (!customer || !conversation) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    const metadataToUpdate = await getMetadata(req, metadata ?? {});

    const updatedCustomer = await prisma.customer.update({
      where: { id: customer.id },
      data: {
        name: name.trim(),
        email: email.trim(),
        expiresAt: new Date(Date.now() + SESSION_DURATION_MS),
        metadata: { ...(customer.metadata as object), ...metadataToUpdate },
      },
    });

    const chatbot = await getChatbot();

    const state = await chatbot.getState({
      configurable: {
        thread_id: conversation.threadId,
      },
    });

    const values = state.values as { messages: BaseMessage[] };
    const all = values.messages ?? [];

    const lastAIMessage = [...all]
      .reverse()
      .find((m: any) => m._getType && m._getType() === "ai");

    let replyText: string | null = null;

    if (lastAIMessage) {
      if (typeof lastAIMessage.content === "string") {
        replyText = lastAIMessage.content;
      } else if (Array.isArray(lastAIMessage.content)) {
        replyText = lastAIMessage.content
          .filter((c: any) => c.type === "text")
          .map((c: any) => c.text)
          .join("\n");
      }
    }

    return res.status(200).json({
      message: "Customer identified successfully",
      agentMessage: {
        id: randomUUID(),
        from: "assistant",
        content: replyText,
      },
      updatedCustomer,
    });
  } catch (error) {
    console.error("Error identifying customer:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};
