import { WidgetInitResponse } from "@/types/widget";
import { ApiError, axiosInstance, WIDGET_SESSION_HEADER } from "../axios";
import { useWidgetSessionStore } from "@/store/useWidgetSessionStore";

const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080/api/v1";

// The returning customer is identified by the session token header (see lib/axios).
export const getWidgetInitialization = async (
  workspaceId: string
): Promise<WidgetInitResponse> => {
  const { data } = await axiosInstance.get(`/widget/init/${workspaceId}`);
  return data;
};

export const startWidgetConversation = async (workspaceId: string, firstMessage: string) => {
  const url = `workspace/${workspaceId}/conversations/start`;
  const { data } = await axiosInstance.post(url, { firstMessage });
  return data;
};

export const identifyWidgetCustomer = async (
  workspaceId: string,
  customerInfo: { customerId: string; name?: string; email?: string,conversationId: string }
) => {
  const url = `widget/${workspaceId}/identify`;
  const { data } = await axiosInstance.post(url, customerInfo);
  return data;
};

export const sendMessage = async (
  workspaceId: string,
  conversationId: string,
  message: string
) => {
  const url = `workspace/${workspaceId}/conversations/${conversationId}/messages/create`;
  const { data } = await axiosInstance.post(url, { message });
  return data;
};

export const getConversationMessages = async (
  workspaceId: string,
  conversationId: string
) => {
  const url = `workspace/${workspaceId}/conversations/${conversationId}/messages`;
  const { data } = await axiosInstance.get(url);
  return data;
};

export const getLastMessage = async (
  workspaceId: string,
  conversationId: string
) => {
  const url = `workspace/${workspaceId}/conversations/${conversationId}/messages/last`;
  const { data } = await axiosInstance.get(url);
  return data;
};
export type StreamedReply =
  | { status: "ok"; reply: string }
  | { status: "human_takeover"; reply: null };

/** Thrown when the backend has no streaming endpoint (e.g. mid-deploy). */
export class StreamingUnavailableError extends Error {}

/**
 * Send a message and receive the AI's reply as it's written. Calls `onToken`
 * with each piece of text, and resolves with the final saved reply.
 * Uses fetch because EventSource can't POST.
 */
export const streamMessage = async (
  workspaceId: string,
  conversationId: string,
  message: string,
  onToken: (text: string) => void,
): Promise<StreamedReply> => {
  const { sessionToken } = useWidgetSessionStore.getState();
  const response = await fetch(
    `${apiBaseUrl}/workspace/${workspaceId}/conversations/${conversationId}/messages/stream`,
    {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(sessionToken ? { [WIDGET_SESSION_HEADER]: sessionToken } : {}),
      },
      body: JSON.stringify({ message }),
    },
  );

  const contentType = response.headers.get("content-type") ?? "";
  if (!response.ok) {
    // Express's built-in 404 (no such route) is HTML, not our JSON errors.
    if (response.status === 404 && !contentType.includes("application/json")) {
      throw new StreamingUnavailableError("Streaming endpoint not available");
    }
    const body = await response.json().catch(() => null);
    throw new ApiError(body?.message ?? "Request failed", response.status);
  }
  if (!contentType.includes("text/event-stream") || !response.body) {
    throw new StreamingUnavailableError("Response is not a stream");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: StreamedReply | null = null;

  const handleEvent = (raw: string) => {
    let event = "message";
    let data = "";
    for (const line of raw.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) data += line.slice(5).trim();
    }
    if (!data) return;
    const payload = JSON.parse(data);
    if (event === "token" && typeof payload.text === "string") onToken(payload.text);
    else if (event === "done") result = payload as StreamedReply;
    else if (event === "error") throw new ApiError(payload.message ?? "Stream failed", 500);
  };

  while (true) {
    const { done, value } = await reader.read();
    if (value) buffer += decoder.decode(value, { stream: true });
    let separator = buffer.indexOf("\n\n");
    while (separator !== -1) {
      handleEvent(buffer.slice(0, separator));
      buffer = buffer.slice(separator + 2);
      separator = buffer.indexOf("\n\n");
    }
    if (done) break;
  }

  if (!result) throw new ApiError("Stream ended without a reply", 500);
  return result;
};
