-- Workspace.plan drives plan limits but was only set when the workspace was
-- created (usually before the first payment). Copy the plan from each user's
-- active subscription so existing paying customers get their limits.
UPDATE "Workspace" AS w
SET "plan" = s."plan"
FROM "Subscription" AS s
WHERE s."userId" = w."userId"
  AND s."status" = 'ACTIVE'
  AND s."endsAt" > NOW()
  AND w."plan" <> s."plan";
