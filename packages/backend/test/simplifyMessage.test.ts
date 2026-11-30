import { describe, expect, it } from "vitest";
import { AIMessage, HumanMessage } from "@langchain/core/messages";
import { simplifyMessage } from "../src/utils/messages/simplifyMessages";

describe("simplifyMessage", () => {
  it("keeps the same id across calls", () => {
    const message = new HumanMessage({
      content: "Hi",
      additional_kwargs: { timestamp: 1 },
    });
    expect(simplifyMessage(message)?.id).toBe(simplifyMessage(message)?.id);
  });

  it("uses the message's own id when it has one", () => {
    const message = new AIMessage({ content: "Hello", id: "msg-1" });
    expect(simplifyMessage(message)).toEqual({
      id: "msg-1",
      from: "assistant",
      content: "Hello",
    });
  });

  it("drops tool-call-only AI messages and joins text parts", () => {
    const toolOnly = new AIMessage({
      content: [{ type: "functionCall", functionCall: {} } as never],
    });
    expect(simplifyMessage(toolOnly)).toBeNull();

    const parts = new AIMessage({
      content: [
        { type: "text", text: "a" },
        { type: "text", text: "b" },
      ],
    });
    expect(simplifyMessage(parts)?.content).toBe("a\nb");
  });
});
