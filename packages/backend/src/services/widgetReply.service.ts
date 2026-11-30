import { AIMessage, BaseMessage, HumanMessage } from "@langchain/core/messages";
import { getChatbot } from "../config/langgraph";
import { publishConversationEvent } from "./conversationEvents.service";

const isGreeting = (message: string) =>
  /^(hi|hii|hello|hey|yo|good\s+(morning|afternoon|evening))[\s!.?]*$/i.test(
    message.trim(),
  );

/** Text of an AI message, whether its content is a string or content parts. */
export const extractText = (content: unknown, separator = ""): string => {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .filter((part) => part?.type === "text" && typeof part.text === "string")
      .map((part) => part.text as string)
      .join(separator);
  }
  return "";
};

export type WidgetReply =
  | { status: "ok"; reply: string }
  | { status: "human_takeover"; reply: null };

type ReplyOptions = {
  workspaceId: string;
  conversation: { id: string; threadId: string; status: string };
  message: string;
  /**
   * Called with each piece of text as the AI writes it. When given, the reply
   * is streamed; otherwise the full reply is awaited. The returned `reply` is
   * always the final saved answer (it can differ from the streamed text when
   * the AI wrote something before calling a tool).
   */
  onToken?: (text: string) => void;
};

/**
 * Run the AI for a widget message (or hand it to a human if the chat is
 * escalated) and return the reply. Shared by the regular and streaming
 * message endpoints so they behave identically.
 */
export const replyToWidgetMessage = async ({
  workspaceId,
  conversation,
  message,
  onToken,
}: ReplyOptions): Promise<WidgetReply> => {
  const chatbot = await getChatbot();
  const config = {
    configurable: {
      thread_id: conversation.threadId,
      workspaceId,
      conversationId: conversation.id,
    },
  };
  const humanMessage = () =>
    new HumanMessage({
      content: message,
      additional_kwargs: { timestamp: Date.now() },
    });

  if (conversation.status === "escalated") {
    await chatbot.updateState(config, { messages: [humanMessage()] });
    publishConversationEvent({ type: "message", conversationId: conversation.id });
    return { status: "human_takeover", reply: null };
  }

  let messages: BaseMessage[];

  try {
    if (onToken) {
      // "messages" mode yields LLM tokens as they're generated.
      const stream = await chatbot.stream(
        { messages: [humanMessage()] },
        { ...config, streamMode: "messages" },
      );
      for await (const [chunk, metadata] of stream) {
        if (metadata?.langgraph_node !== "llmCall") continue;
        const text = extractText(chunk?.content);
        if (text) onToken(text);
      }
      const state = await chatbot.getState(config);
      messages = (state.values as { messages?: BaseMessage[] }).messages ?? [];
    } else {
      const finalState = await chatbot.invoke({ messages: [humanMessage()] }, config);
      messages = finalState.messages ?? [];
    }
  } catch (error) {
    console.error("AI response failed:", error);

    const fallbackReply = isGreeting(message)
      ? "Hello! How can I help you today?"
      : "I'm having trouble generating an answer right now. Please try again in a moment.";

    await chatbot.updateState(config, {
      messages: [
        humanMessage(),
        new AIMessage({
          content: fallbackReply,
          additional_kwargs: { timestamp: Date.now() },
        }),
      ],
    });
    publishConversationEvent({ type: "message", conversationId: conversation.id });
    return { status: "ok", reply: fallbackReply };
  }

  const last = messages[messages.length - 1];
  let reply =
    last?._getType?.() === "ai" ? extractText(last.content, "\n") : "";

  if (!reply.trim()) {
    reply = isGreeting(message)
      ? "Hello! How can I help you today?"
      : "I couldn't generate a specific answer for that yet. Could you share a little more detail?";
  }

  publishConversationEvent({ type: "message", conversationId: conversation.id });
  return { status: "ok", reply };
};
