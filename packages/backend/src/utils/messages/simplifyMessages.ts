import { BaseMessage } from "@langchain/core/messages";
import { createHash } from "crypto";

type SimplifiedMessage = {
  id: string;
  from: string;
  content: string;
};

/**
 * A stable id for a message, so the widget and inbox can tell it's the same
 * message across refetches. LangGraph's messages reducer assigns ids; older
 * messages without one get a deterministic hash instead of a random id.
 */
const getStableId = (msg: BaseMessage, type: string) => {
  if (msg.id) return msg.id;
  const timestamp = (msg.additional_kwargs as { timestamp?: number })?.timestamp ?? "";
  const content =
    typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content);
  return createHash("sha1").update(`${type}:${timestamp}:${content}`).digest("hex");
};

export const simplifyMessage = (
  msg: BaseMessage,
): SimplifiedMessage | null => {
  const type = (msg as any)._getType?.();

  if (type === "human") {
    return {
      id: getStableId(msg, type),
      from: "user",
      content: msg.content as string
    };
  }

  if (type === "ai") {
    const content = msg.content as any;
    if (typeof content === "string") {
      return {
        id: getStableId(msg, type),
        from: "assistant",
        content
      };
    }
    if (Array.isArray(content)) {
      const hasOnlyFunctionCall =
        content.length &&
        content.every((c) => c.type === "functionCall" || c.type === "tool");
      if (hasOnlyFunctionCall) return null;

      const textParts = content
        .filter((c: any) => c.type === "text")
        .map((c: any) => c.text);
      if (textParts.length) {
        return {
          id: getStableId(msg, type),
          from: "assistant",
          content: textParts.join("\n")
        };
      }
      return null;
    }
  }

  return null;
}
