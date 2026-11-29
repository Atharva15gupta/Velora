import { Resend } from "resend";

const DEFAULT_FROM = "Velora Support <onboarding@resend.dev>";
let warnedAboutTestSender = false;

type EscalationEmailPayload = {
  to: string;
  customerDisplayName: string;
  customerEmail: string;
  messagePreview: string;
  conversationUrl: string;
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const sendEscalationEmail = async ({
  to,
  customerDisplayName,
  customerEmail,
  messagePreview,
  conversationUrl,
}: EscalationEmailPayload) => {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    console.warn(
      "Skipping escalation email because RESEND_API_KEY is not configured.",
    );
    return;
  }

  // onboarding@resend.dev only delivers to the Resend account owner's address.
  // Set RESEND_FROM_EMAIL to a sender on a domain verified in Resend.
  const from = process.env.RESEND_FROM_EMAIL || DEFAULT_FROM;
  if (from === DEFAULT_FROM && !warnedAboutTestSender) {
    console.warn(
      "RESEND_FROM_EMAIL is not set; using Resend's test sender, which only delivers to your own Resend account email.",
    );
    warnedAboutTestSender = true;
  }

  const resend = new Resend(apiKey);

  const html = `
    <div style="font-family: Arial, sans-serif; color: #1f2937; line-height: 1.6;">
      <h2 style="margin-bottom: 12px;">New escalated conversation</h2>
      <p style="margin: 0 0 8px;"><strong>Customer:</strong> ${escapeHtml(customerDisplayName)}</p>
      <p style="margin: 0 0 8px;"><strong>Email:</strong> ${escapeHtml(customerEmail)}</p>
      <p style="margin: 0 0 8px;"><strong>Message preview:</strong></p>
      <p style="margin: 0 0 16px; padding: 12px; background: #f3f4f6; border-radius: 8px;">${escapeHtml(messagePreview)}</p>
      <a
        href="${escapeHtml(conversationUrl)}"
        style="display: inline-block; padding: 10px 16px; background: #406AAF; color: #ffffff; text-decoration: none; border-radius: 8px;"
      >
        Open conversation
      </a>
    </div>
  `;

  const { data, error } = await resend.emails.send({
    from,
    to: [to],
    subject: "New escalated conversation",
    html,
  });

  if (error) {
    console.error("Resend error:", error);
    throw new Error(error.message ?? "Failed to send escalation email");
  }

  return data;
};
