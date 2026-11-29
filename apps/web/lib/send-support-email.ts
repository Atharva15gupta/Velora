"use server";

import { auth } from "@clerk/nextjs/server";
import { Resend } from "resend";
import { z } from "zod";
import { EmailTemplate } from "@/components/email-template";

const resend = new Resend(process.env.RESEND_API_KEY);

// onboarding@resend.dev only delivers to the Resend account owner's address;
// set RESEND_FROM_EMAIL to a sender on a domain verified in Resend.
const FROM = process.env.RESEND_FROM_EMAIL || "Velora Support <onboarding@resend.dev>";
const TO = process.env.SUPPORT_EMAIL_TO || "atharvagupta039@gmail.com";

const payloadSchema = z.object({
    type: z.enum(["feature", "bug"]),
    name: z.string().min(1).max(200),
    email: z.string().email().max(320),
    title: z.string().min(1).max(200),
    description: z.string().min(1).max(5000),
    priority: z.string().max(20).optional(),
    steps: z.string().max(5000).optional(),
});

export type SupportEmailPayload = z.infer<typeof payloadSchema>;

export async function sendSupportEmail(input: SupportEmailPayload) {
    // Server actions are callable by anyone with the action id, so require a signed-in user.
    const { userId } = await auth();
    if (!userId) {
        throw new Error("You must be signed in to contact support");
    }

    const { type, name, email, title, description, priority, steps } =
        payloadSchema.parse(input);

    const subjectMap: Record<string, string> = {
        feature: `Feature Request: ${title}`,
        bug: `Bug Report: ${title}`,
    };

    const { data, error } = await resend.emails.send({
        from: FROM,
        to: [TO],
        replyTo: email,
        subject: subjectMap[type] ?? `Support: ${title}`,
        react: EmailTemplate({ type, name, email, title, description, priority, steps }),
    });

    if (error) {
        console.error("Resend error:", error);
        throw new Error(error.message ?? "Failed to send email");
    }

    return data;
}
