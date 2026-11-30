"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChatHeader } from "@/components/chatScreen/ChatHeader";
import { useWidgetScreenStore } from "@/store/useWidgetScreenStore";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { useWidgetSessionStore } from "@/store/useWidgetSessionStore";
import {
  useConversationMessages,
  useIdentifyCustomer,
  useSendMessage,
  useStartConversation,
} from "@/hooks/useWidget";
import { Greeting } from "@/components/chatScreen/Greeting";
import { MessageLoader } from "@/components/chatScreen/MessageLoader";
import { MessageList } from "@/components/chatScreen/MessageList";
import {
  IdentityForm,
  IdentityFormData,
} from "@/components/chatScreen/IdentityForm";
import { ChatInput, ChatInputData } from "@/components/chatScreen/ChatInput";
import { useConversationEvents } from "@/hooks/useConversationEvents";
import {
  streamMessage,
  StreamingUnavailableError,
} from "@/lib/api/widget";
import { useQueryClient } from "@tanstack/react-query";

interface ChatMessage {
  from: "user" | "assistant";
  content: string;
  id: string;
}

const getMessageSignature = (messages: ChatMessage[]) =>
  messages.map((message) => `${message.from}:${message.content}`).join("|");

export const ChatScreen = () => {
  const { setCurrentScreen } = useWidgetScreenStore();
  const { workspace } = useWorkspaceStore();
  const greetingMessage = workspace?.greetMessage || "";

  const { customerId, conversationId, setSession } = useWidgetSessionStore();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [showIdentityForm, setShowIdentityForm] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const {
    data: historyData,
    isLoading: historyLoading,
    isError: historyError,
    error: historyErrorDetails,
  } = useConversationMessages(workspace?.id || "", conversationId || "");

  const isEscalated = historyData?.status === "escalated";

  const startConversationMutation = useStartConversation();
  const sendMessageMutation = useSendMessage();
  const identifyCustomerMutation = useIdentifyCustomer();

  const queryClient = useQueryClient();
  // "waiting": request sent, no text yet (show the typing indicator);
  // "streaming": the reply is arriving in its bubble.
  const [streamPhase, setStreamPhase] = useState<"idle" | "waiting" | "streaming">("idle");

  const isSendingMessage =
    startConversationMutation.isPending ||
    sendMessageMutation.isPending ||
    streamPhase !== "idle";
  const showTypingIndicator =
    startConversationMutation.isPending ||
    sendMessageMutation.isPending ||
    streamPhase === "waiting";
  const isIdentifying = identifyCustomerMutation.isPending;
  const messageSignature = getMessageSignature(messages);
  const timezoneOffset = new Date().getTimezoneOffset();
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  useConversationEvents(workspace?.id || "", conversationId || "", () => {
    setSession({ customerId: null, conversationId: null });
    setMessages([]);
    setShowIdentityForm(false);
    setCurrentScreen("home");
  });

  const scrollToBottom = () => {
    if (!scrollContainerRef.current) return;
    setTimeout(() => {
      if (!scrollContainerRef.current) return;
      scrollContainerRef.current.scrollTo({
        top: scrollContainerRef.current.scrollHeight,
        behavior: "smooth",
      });
    }, 50);
  };

  const streamAssistantReply = useCallback((fullText: string) => {
    const id = crypto.randomUUID();
    setMessages((prev) => [...prev, { from: "assistant", content: "", id }]);

    let index = 0;
    const chunkSize = 3;

    const step = () => {
      index += chunkSize;
      const nextContent = fullText.slice(0, index);

      setMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, content: nextContent } : m))
      );

      if (index < fullText.length) {
        requestAnimationFrame(step);
      }
    };

    requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messageSignature, showIdentityForm, isSendingMessage]);


  useEffect(() => {
    if (historyError) {
      const status = (
        historyErrorDetails as { response?: { status?: number } } | null
      )?.response?.status;
      if (status === 404 || status === 401) {
        setSession({ customerId: null, conversationId: null });
        setCurrentScreen("home");
        return;
      }
      console.error("Error fetching messages");
      setCurrentScreen("error");
      return;
    }

    if (historyLoading || !historyData) return;

    const serverMessages: ChatMessage[] = historyData.messages || [];

    setMessages((prev) => {
      const persistedLocalMessages = prev.filter(
        (message) => !message.id.startsWith("temp-"),
      );

      if (
        getMessageSignature(persistedLocalMessages) ===
        getMessageSignature(serverMessages)
      ) {
        return prev;
      }

      if (prev.length > 0 && serverMessages.length === prev.filter(m => !m.id.startsWith("temp-")).length) {
        const lastServerMsg = serverMessages[serverMessages.length - 1];
        const lastLocalRealMsg = [...prev].reverse().find(m => !m.id.startsWith("temp-"));

        if (lastServerMsg && lastLocalRealMsg && lastServerMsg.id === lastLocalRealMsg.id) {
          return prev;
        }
      }
      const nextMessages = [...serverMessages];
      const serverContentSet = new Set(serverMessages.map((m) => m.content));

      const pendingLocalMessages = prev.filter(
        (m) => m.id.startsWith("temp-") && !serverContentSet.has(m.content)
      );

      return [...nextMessages, ...pendingLocalMessages];
    });

    if (historyData.isIdentified === false) {
      setShowIdentityForm((prev) => prev || false);
    }

    setShowIdentityForm(historyData.isIdentified === false);
  }, [historyError, historyErrorDetails, historyData, historyLoading, setCurrentScreen, setSession]);

  const pushMessage = (from: "user" | "assistant", content: string) => {
    setMessages((prev) => [
      ...prev,
      { from, content, id: `temp-${Date.now()}` },
    ]);
  };

  /**
   * Send a message and show the AI's reply as it's written. Falls back to the
   * regular request (and the typing animation) if streaming isn't available.
   */
  const sendAndStreamReply = async (
    workspaceId: string,
    activeConversationId: string,
    text: string,
  ): Promise<{ status?: string; reply?: string | null; streamed?: boolean }> => {
    const bubbleId = `temp-stream-${Date.now()}`;
    let bubbleShown = false;
    setStreamPhase("waiting");

    try {
      const result = await streamMessage(
        workspaceId,
        activeConversationId,
        text,
        (token) => {
          if (!bubbleShown) {
            bubbleShown = true;
            setStreamPhase("streaming");
            setMessages((prev) => [
              ...prev,
              { from: "assistant", content: token, id: bubbleId },
            ]);
            return;
          }
          setMessages((prev) =>
            prev.map((m) =>
              m.id === bubbleId ? { ...m, content: m.content + token } : m,
            ),
          );
        },
      );

      if (result.status === "ok") {
        // Show the final saved reply (it can differ from the streamed text if
        // the AI wrote something before looking things up). If the refreshed
        // history already shows it, drop the streamed bubble instead.
        setMessages((prev) => {
          const alreadyShown = prev.some(
            (m) =>
              !m.id.startsWith("temp-") &&
              m.from === "assistant" &&
              m.content === result.reply,
          );
          if (alreadyShown) return prev.filter((m) => m.id !== bubbleId);
          if (prev.some((m) => m.id === bubbleId)) {
            return prev.map((m) =>
              m.id === bubbleId ? { ...m, content: result.reply } : m,
            );
          }
          return [...prev, { from: "assistant", content: result.reply, id: bubbleId }];
        });
      } else if (bubbleShown) {
        setMessages((prev) => prev.filter((m) => m.id !== bubbleId));
      }

      queryClient.invalidateQueries({ queryKey: ["last-message"] });
      queryClient.invalidateQueries({
        queryKey: ["conversationMessages", activeConversationId],
      });
      return { ...result, streamed: true };
    } catch (error) {
      if (bubbleShown) {
        setMessages((prev) => prev.filter((m) => m.id !== bubbleId));
      }
      if (!(error instanceof StreamingUnavailableError)) throw error;
      return sendMessageMutation.mutateAsync({
        workspaceId,
        conversationId: activeConversationId,
        message: text,
      });
    } finally {
      setStreamPhase("idle");
    }
  };

  const handleSendMessage = async (data: ChatInputData) => {
    if (!workspace?.id) return;

    const text = data.message.trim();
    if (showIdentityForm) return;

    const tempId = "temp-" + Date.now();
    setMessages((prev) => [
      ...prev,
      { from: "user", content: text, id: tempId },
    ]);

    try {
      if (isEscalated && conversationId) {
        const res = await sendMessageMutation.mutateAsync({
          workspaceId: workspace.id,
          conversationId,
          message: text,
        });

        if (res?.status === "human_takeover") {
          pushMessage(
            "assistant",
            "A team member has this chat open and will reply here.",
          );
        }

        return;
      }

      if (!customerId || !conversationId) {
        const data = await startConversationMutation.mutateAsync({
          workspaceId: workspace.id,
          firstMessage: text,
        });

        const res = data?.response;

        if (res) {
          if (res.customerId || res.conversationId) {
            setSession({
              customerId: res.customerId ?? null,
              conversationId: res.conversationId ?? null,
              sessionToken: res.sessionToken ?? null,
            });
          }

          if (res.type === "need_identity") {
            setShowIdentityForm(true);
          } else if (res.reply) {
            pushMessage("assistant", res.reply);
          }
        } else {
          pushMessage("assistant", "Unable to start conversation.");
        }
        return;
      }

      const res = await sendAndStreamReply(workspace.id, conversationId, text);

      if (res?.status === "ok" && res.reply && !res.streamed) {
        streamAssistantReply(res.reply);
      } else if (res?.status === "human_takeover") {
        pushMessage(
          "assistant",
          "A team member has this chat open and will reply here.",
        );
      } else if (res?.status === "expired") {
        setSession({ customerId: null, conversationId: null });
        pushMessage("assistant", "Your session expired. Starting a new chat.");
        setCurrentScreen("home");
      }
    } catch (error) {
      const status = (error as { response?: { status?: number } } | null)
        ?.response?.status;
      if (status === 404 || status === 401) {
        setSession({ customerId: null, conversationId: null });
        setMessages([]);
        setShowIdentityForm(false);
        setCurrentScreen("home");
        return;
      }
      if ((status === 429 || status === 400) && error instanceof Error) {
        // Rate limited or message too long: show the server's explanation.
        pushMessage("assistant", error.message);
        return;
      }
      console.error("Error sending message:", error);
      pushMessage("assistant", "Sorry, I ran into an issue. Please try again in a moment.");
    }
  };

  const handleIdentitySubmit = async (data: IdentityFormData) => {
    if (!workspace?.id || !customerId || !conversationId) {
      console.error("Missing session data for identity submit", {
        workspaceId: workspace?.id,
        customerId,
        conversationId,
      });
      return;
    }

    try {
      const res = await identifyCustomerMutation.mutateAsync({
        workspaceId: workspace.id,
        customerInfo: {
          customerId,
          name: data.name.trim(),
          email: data.email.trim(),
          conversationId,
          metadata: {
            language: navigator.language,
            // The page the customer is on (passed by the embed script); the
            // widget itself runs in an iframe on a different URL.
            currentUrl:
              new URLSearchParams(window.location.search).get("pageUrl") ||
              document.referrer ||
              window.location.href,
            timezone,
            timezoneOffset,
          },
        },
      });

      setShowIdentityForm(false);

      if (res?.agentMessage?.content) {
        pushMessage("assistant", res.agentMessage.content);
      } else {
        pushMessage("assistant", "Thanks — how can we help next?");
      }
    } catch (err) {
      const status = (err as { response?: { status?: number } } | null)
        ?.response?.status;
      if (status === 404 || status === 401) {
        // Session or conversation is gone: start over from the home screen.
        setSession({ customerId: null, conversationId: null });
        setMessages([]);
        setShowIdentityForm(false);
        setCurrentScreen("home");
        return;
      }
      if ((status === 400 || status === 429) && err instanceof Error) {
        // Invalid name/email or rate limited: keep the form open and explain.
        pushMessage("assistant", err.message);
        return;
      }
      console.error("Error identifying customer:", err);
      setCurrentScreen("error");
    }
  };

  if (!workspace) {
    return null;
  }

  return (
    <div className="flex flex-col h-full relative rounded-3xl bg-neutral-50 dark:bg-neutral-900 transition-colors">
      <ChatHeader setCurrentScreen={setCurrentScreen} workspace={workspace} />
      <div
        ref={scrollContainerRef}
        style={{ overflowAnchor: "none" }}
        className="flex-1 pt-4 overflow-y-auto px-3 space-y-2 scrollbar-w-1 scrollbar scrollbar-thumb-neutral-300 scrollbar-track-transparent text-neutral-700 dark:text-neutral-100"
      >
        {greetingMessage && !historyLoading && (
          <Greeting greetingMessage={greetingMessage} />
        )}

        {historyLoading && <MessageLoader />}

        <MessageList messages={messages} />

        {showTypingIndicator && !showIdentityForm && !isEscalated && (
          <MessageLoader />
        )}

        {showIdentityForm && (
          <IdentityForm
            handleIdentitySubmit={handleIdentitySubmit}
            isIdentifying={isIdentifying}
          />
        )}
      </div>

      <div className="flex flex-col items-center">
        <ChatInput
          handleSendMessage={handleSendMessage}
          isSendingMessage={isSendingMessage}
          showIdentityForm={showIdentityForm}
        />
        <p className="text-xs my-1.5 tracking-tight text-neutral-400 dark:text-neutral-500">
          Powered by Velora
        </p>
      </div>
    </div>
  );
};


