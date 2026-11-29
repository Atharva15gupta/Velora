-- Bring the migration history in line with schema.prisma.
-- Earlier databases were patched by hand (create-sub-table.js), so every
-- statement is idempotent and safe to run on those as well.

-- Passwords moved to Clerk; inserting a user failed on this NOT NULL column.
ALTER TABLE "User" DROP COLUMN IF EXISTS "password";

-- Razorpay columns used by the subscription webhook.
ALTER TABLE "Subscription" ADD COLUMN IF NOT EXISTS "razorpaySubscriptionId" TEXT;
ALTER TABLE "Subscription" ADD COLUMN IF NOT EXISTS "razorpayCustomerId" TEXT;
ALTER TABLE "Subscription" ADD COLUMN IF NOT EXISTS "razorpayPlanId" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Subscription_razorpaySubscriptionId_key" ON "Subscription"("razorpaySubscriptionId");
