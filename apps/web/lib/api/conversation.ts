import { axiosInstance } from "../axios";

export const CONVERSATIONS_PAGE_SIZE = 20;

export const getAllConversations = async (
  workspaceId: string,
  status: string,
  cursor?: string | null
) => {
  const params = new URLSearchParams({ limit: String(CONVERSATIONS_PAGE_SIZE) });
  if (status !== "all") params.set("status", status);
  if (cursor) params.set("cursor", cursor);
  const { data } = await axiosInstance.get(
    `workspace/${workspaceId}/conversations?${params}`
  );
  return data as { conversations: unknown[]; nextCursor?: string | null };
};

export const getConversationStatus = async (conversationId: string) => {
  const { data } = await axiosInstance.get(
    `workspace/conversations/${conversationId}/status`
  );
  return data;
};

export const updateConversationStatus = async (
  conversationId: string,
  status: string
) => {
  const { data } = await axiosInstance.put(
    `workspace/conversations/${conversationId}/status`,
    { status }
  );
  return data;
};

export const deleteConversation = async (conversationId: string) => {
  const { data } = await axiosInstance.delete(
    `workspace/conversations/${conversationId}`
  );
  return data;
};
