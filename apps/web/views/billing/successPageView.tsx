"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getSubscriptionDetails } from "@/lib/api/subscription";
import { Loader2, ArrowRight, CircleCheckBig, Check } from "lucide-react";
import { Button } from "@workspace/ui/components/button";
import { useRouter } from "next/navigation";

export const SuccessPageView = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isSyncing, setIsSyncing] = useState(true);
  // True if Razorpay's confirmation hadn't arrived yet when we stopped waiting.
  const [isDelayed, setIsDelayed] = useState(false);

  // The subscription is recorded when Razorpay's webhook reaches the backend,
  // which can take a few seconds after checkout. Wait for it (up to ~30s).
  useEffect(() => {
    let cancelled = false;
    let redirectTimer: ReturnType<typeof setTimeout> | undefined;

    const sync = async () => {
      for (let attempt = 0; attempt < 15 && !cancelled; attempt++) {
        try {
          const subscription = await getSubscriptionDetails();
          const isActive =
            !!subscription &&
            subscription.status === "ACTIVE" &&
            new Date(subscription.endsAt).getTime() > Date.now();
          if (isActive) {
            queryClient.setQueryData(["subscription"], subscription);
            if (cancelled) return;
            setIsSyncing(false);
            redirectTimer = setTimeout(() => router.replace("/dashboard"), 2000);
            return;
          }
        } catch (err) {
          console.error("Failed to check subscription", err);
        }
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
      if (cancelled) return;
      queryClient.invalidateQueries({ queryKey: ["subscription"] });
      setIsDelayed(true);
      setIsSyncing(false);
    };

    sync();
    return () => {
      cancelled = true;
      if (redirectTimer) clearTimeout(redirectTimer);
    };
  }, [router, queryClient]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-neutral-50 p-4">
      <div className="p-2.5 bg-[#406AAF]/10 rounded-2xl">
        <div className="w-full max-w-sm bg-white rounded-2xl text-center">
          <div className="bg-[#406AAF] p-5 rounded-t-2xl">
            <div className="flex justify-center mb-5">
              <div className="size-16 bg-white rounded-full flex items-center justify-center text-[#406AAF]">
                <CircleCheckBig className="size-9" strokeWidth={2.5} />
              </div>
            </div>

            <h2 className="text-2xl font-semibold text-white mb-2 tracking-tight">
              Payment Successful!
            </h2>

            <p className="text-white/70 text-xs tracking-tight">
              Thank you for subscribing. Your account is now active and we&apos;re
              getting everything ready for you.
            </p>
          </div>

          <div className="p-4 flex flex-col gap-3">
            <div className="bg-neutral-100 rounded-lg px-4 py-2.5  flex items-center justify-center gap-2 text-left">
              {isSyncing ? (
                <Loader2 className="size-4 text-neutral-400 animate-spin" />
              ) : (
                <Check className="size-4 text-[#406AAF]" strokeWidth={3.5} />
              )}
              <span className={`text-sm text-neutral-600 font-medium tracking-tight ${isSyncing ? " animate-pulse" : "text-[#406AAF]"}`}>
                {isSyncing
                  ? "Syncing subscription..."
                  : isDelayed
                    ? "Payment received. Your plan will appear shortly."
                    : "Subscription synced"}
              </span>
            </div>

            <div className="">
              <p className="text-xs text-neutral-400 mb-5 tracking-tight">
                You will be redirected to workspace setup in a moment...
              </p>

              <Button
                onClick={() => router.replace("/dashboard")}
                disabled={isSyncing}
                className="w-full group"
              >
                Continue to Dashboard
                <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
