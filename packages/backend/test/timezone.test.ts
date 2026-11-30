import { describe, expect, it } from "vitest";
import {
  createZonedParts,
  resolveTimeZone,
} from "../src/utils/analytics/timezone";

describe("analytics time zones", () => {
  const instant = new Date("2026-11-30T20:15:00Z"); // Monday 20:15 UTC

  it("buckets by the user's time zone", () => {
    const ist = createZonedParts("Asia/Kolkata")(instant);
    expect(ist).toEqual({ hour: 1, weekday: 2, dateKey: "Dec 1" });
  });

  it("falls back to UTC for invalid or missing zones", () => {
    expect(resolveTimeZone("Not/AZone")).toBe("UTC");
    expect(resolveTimeZone(undefined)).toBe("UTC");
    expect(createZonedParts(resolveTimeZone("bad"))(instant)).toEqual({
      hour: 20,
      weekday: 1,
      dateKey: "Nov 30",
    });
  });

  it("reports midnight as hour 0", () => {
    expect(createZonedParts("UTC")(new Date("2026-11-30T00:30:00Z")).hour).toBe(0);
  });
});
