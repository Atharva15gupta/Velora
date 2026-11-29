import crypto from "crypto";

/**
 * Widget session tokens bind an anonymous widget visitor (customer) to a
 * workspace. The token is `<customerId>.<hmac>` where the HMAC covers both the
 * workspace and customer ids, so a token can't be replayed against another
 * workspace or reused for another customer.
 */

let warnedAboutFallback = false;

const getSecret = () => {
  const secret = process.env.WIDGET_SESSION_SECRET;
  if (secret) return secret;

  // Fall back to the Clerk secret so existing deployments keep working, but
  // a dedicated secret should be configured.
  const fallback = process.env.CLERK_SECRET_KEY;
  if (fallback) {
    if (!warnedAboutFallback) {
      console.warn(
        "WIDGET_SESSION_SECRET is not set; deriving widget session tokens from CLERK_SECRET_KEY. Set WIDGET_SESSION_SECRET.",
      );
      warnedAboutFallback = true;
    }
    return `widget-session:${fallback}`;
  }

  throw new Error("WIDGET_SESSION_SECRET is not set in environment");
};

const sign = (workspaceId: string, customerId: string) =>
  crypto
    .createHmac("sha256", getSecret())
    .update(`${workspaceId}:${customerId}`)
    .digest("base64url");

export const createWidgetSessionToken = (
  workspaceId: string,
  customerId: string,
) => `${customerId}.${sign(workspaceId, customerId)}`;

/** Returns the customerId if the token is valid for this workspace, else null. */
export const verifyWidgetSessionToken = (
  workspaceId: string,
  token: unknown,
): string | null => {
  if (typeof token !== "string" || token.length > 512) return null;

  const separator = token.lastIndexOf(".");
  if (separator <= 0) return null;

  const customerId = token.slice(0, separator);
  const signature = Buffer.from(token.slice(separator + 1));
  const expected = Buffer.from(sign(workspaceId, customerId));

  if (
    signature.length !== expected.length ||
    !crypto.timingSafeEqual(signature, expected)
  ) {
    return null;
  }

  return customerId;
};

export const WIDGET_SESSION_HEADER = "x-velora-session";
