import { describe, expect, it } from "vitest";
import {
  createWidgetSessionToken,
  verifyWidgetSessionToken,
} from "../src/utils/widget/sessionToken";

describe("widget session tokens", () => {
  const token = createWidgetSessionToken("ws-1", "cust-1");

  it("verifies for the same workspace and returns the customer", () => {
    expect(verifyWidgetSessionToken("ws-1", token)).toBe("cust-1");
  });

  it("rejects the token for another workspace", () => {
    expect(verifyWidgetSessionToken("ws-2", token)).toBeNull();
  });

  it("rejects a token whose customer id was swapped", () => {
    const signature = token.slice(token.lastIndexOf("."));
    expect(verifyWidgetSessionToken("ws-1", `cust-2${signature}`)).toBeNull();
  });

  it("rejects tampered, missing and malformed tokens", () => {
    const tampered = token.slice(0, -1) + (token.endsWith("A") ? "B" : "A");
    expect(verifyWidgetSessionToken("ws-1", tampered)).toBeNull();
    expect(verifyWidgetSessionToken("ws-1", undefined)).toBeNull();
    expect(verifyWidgetSessionToken("ws-1", "no-dot")).toBeNull();
    expect(verifyWidgetSessionToken("ws-1", "x".repeat(600))).toBeNull();
  });
});
