"use client";

import { useEffect, useRef } from "react";
import { useAuth } from "@clerk/nextjs";
import { useQueryClient } from "@tanstack/react-query";

// EventSource can't send an Authorization header, so the short-lived Clerk
// session token is passed as a query param (the backend only accepts this on
// the events stream).
const getEventsUrl = (
  workspaceId: string,
  conversationId: string,
  authToken: string,
) => {
  const apiBaseUrl =
    process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080/api/v1";
  const params = new URLSearchParams({ auth_token: authToken });
  return `${apiBaseUrl}/workspace/${workspaceId}/conversations/${conversationId}/events?${params}`;
};

export const useConversationEvents = (
  workspaceId: string,
  conversationId: string,
  onDeleted?: () => void,
) => {
  const queryClient = useQueryClient();
  const { getToken, isSignedIn } = useAuth();
  const getTokenRef = useRef(getToken);
  const onDeletedRef = useRef(onDeleted);

  useEffect(() => {
    onDeletedRef.current = onDeleted;
  }, [onDeleted]);

  useEffect(() => {
    getTokenRef.current = getToken;
  }, [getToken]);

  useEffect(() => {
    if (!workspaceId || !conversationId || !isSignedIn) return;

    let events: EventSource | null = null;
    let cancelled = false;

    const refreshConversation = () => {
      queryClient.invalidateQueries({
        queryKey: ["messages", workspaceId, conversationId],
      });
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
      queryClient.invalidateQueries({
        queryKey: ["conversationStatus", conversationId],
      });
    };

    const connect = async () => {
      const token = await getTokenRef.current();
      if (cancelled || !token) return;

      events = new EventSource(
        getEventsUrl(workspaceId, conversationId, token),
        { withCredentials: true },
      );

      events.addEventListener("message", refreshConversation);
      events.addEventListener("status", refreshConversation);
      events.addEventListener("deleted", () => {
        queryClient.removeQueries({
          queryKey: ["messages", workspaceId, conversationId],
        });
        queryClient.removeQueries({
          queryKey: ["conversationStatus", conversationId],
        });
        queryClient.invalidateQueries({ queryKey: ["conversations"] });
        onDeletedRef.current?.();
      });

      events.onerror = () => {
        events?.close();
      };
    };

    void connect();

    return () => {
      cancelled = true;
      events?.close();
    };
  }, [conversationId, isSignedIn, queryClient, workspaceId]);
};
