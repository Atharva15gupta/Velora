/**
 * Helpers for bucketing analytics by the dashboard user's local time instead
 * of the server's (UTC on most hosts).
 */

/** Returns the IANA time zone if valid (e.g. "Asia/Kolkata"), else "UTC". */
export const resolveTimeZone = (value: unknown): string => {
  if (typeof value !== "string" || !value || value.length > 64) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return "UTC";
  }
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export type ZonedParts = {
  /** 0-23 */
  hour: number;
  /** 0 = Sunday … 6 = Saturday */
  weekday: number;
  /** e.g. "Nov 30" — same format as date-fns "MMM d" */
  dateKey: string;
};

/** Build a function that reads hour, weekday and day label of a Date in `timeZone`. */
export const createZonedParts = (timeZone: string) => {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    hourCycle: "h23",
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  return (date: Date): ZonedParts => {
    const parts = Object.fromEntries(
      formatter.formatToParts(date).map((part) => [part.type, part.value]),
    );
    return {
      hour: Number(parts.hour) % 24,
      weekday: Math.max(0, WEEKDAYS.indexOf(parts.weekday ?? "")),
      dateKey: `${parts.month} ${parts.day}`,
    };
  };
};
