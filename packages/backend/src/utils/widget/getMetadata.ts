import type { Request } from "express";
import { UAParser } from "ua-parser-js";
import { formatTimeWithUTC } from "./formatTimeWithUTC";

type AdditionalMetadata = {
  language: string | null;
  timezone: string | null;
  currentUrl: string | null;
  timezoneOffset: number | null;
};

const GEO_LOOKUP_TIMEOUT_MS = 3000;

const isPublicIp = (ip: string | null): ip is string =>
  !!ip &&
  !/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|fc|fd|fe80:|::ffff:(127|10|192\.168)\.)/i.test(ip);

type GeoInfo = {
  city?: string;
  country_name?: string;
  timezone?: string;
  org?: string;
};

// Best-effort geo lookup: never blocks identification for more than a few seconds.
const lookupGeo = async (ip: string | null): Promise<GeoInfo> => {
  if (!isPublicIp(ip)) return {};
  try {
    const res = await fetch(`https://ipapi.co/${encodeURIComponent(ip)}/json/`, {
      signal: AbortSignal.timeout(GEO_LOOKUP_TIMEOUT_MS),
    });
    if (!res.ok) return {};
    return (await res.json()) as GeoInfo;
  } catch {
    return {};
  }
};

export const getMetadata = async (
  req: Request,
  metadata: AdditionalMetadata
) => {
  try {
    // req.ip honours the app's "trust proxy" setting, so a visitor can't spoof
    // it with their own X-Forwarded-For header.
    const ip = req.ip ?? req.socket.remoteAddress ?? null;

    const ua = UAParser(req.headers["user-agent"]);

    const browser = ua.browser.name
      ? `${ua.browser.name} ${
        ua.browser.version ? ua.browser.version.split(".")[0] : ""
      }`.trim()
      : null;

    const os = ua.os.name ?? null;

    const localTime = formatTimeWithUTC(
      Date.now(),
      metadata.timezoneOffset ?? 0
    );

    const geo = await lookupGeo(ip);

    return {
      ip,
      browser,
      os,
      localTime,
      language: metadata.language ?? null,
      currentUrl: metadata.currentUrl ?? null,
      city: geo.city ?? null,
      country: geo.country_name ?? null,
      timezone: geo.timezone ?? null,
      isp: geo.org ?? null,
    };
  } catch (error) {
    console.error("Error fetching metadata:", error);
    return {
      ip: null,
      browser: null,
      os: null,
      city: null,
      localTime: null,
      country: null,
      timezone: null,
      isp: null,
    };
  }
};
