"use client";

import { useState } from "react";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { useCancelSubscription, useSubscription } from "@/hooks/useSubscription";
import { Button } from "@workspace/ui/components/button";
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@workspace/ui/components/dialog";
import { Check, ArrowUpRight, Sparkles, ShieldCheck, RotateCw } from "lucide-react";
import { cn } from "@workspace/ui/lib/utils";
import Link from "next/link";
import { Section } from "./section";
import { BillingSkeleton } from "./billing-skeleton";
import { PLAN_META, PLAN_FEATURES, PlanKey } from "./billing.constants";

const formatDate = (value: string) =>
    new Date(value).toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
    });

export const BillingTab = () => {
    const { workspace } = useWorkspaceStore();
    const { data: subscription, isLoading } = useSubscription();
    const cancelMutation = useCancelSubscription();
    const [confirmOpen, setConfirmOpen] = useState(false);

    // A subscription grants access until endsAt; a cancelled one keeps
    // access until then but won't renew.
    const hasAccess =
        !!subscription &&
        (subscription.status === "ACTIVE" || subscription.status === "CANCELLED") &&
        new Date(subscription.endsAt).getTime() > Date.now();
    const isCancelling = hasAccess && subscription?.status === "CANCELLED";
    const canCancel =
        hasAccess && subscription?.status === "ACTIVE" && !!subscription.razorpaySubscriptionId;

    const plan = (subscription?.plan ?? "STARTER") as PlanKey;
    const isPro = hasAccess && plan === "PRO";
    const current = PLAN_META[plan] ?? PLAN_META.STARTER;
    const currentFeatures = PLAN_FEATURES[plan] ?? PLAN_FEATURES.STARTER;

    const statusLabel = hasAccess
        ? isCancelling
            ? "Cancelled"
            : "Active"
        : subscription?.status === "PAST_DUE"
            ? "Payment failed"
            : "Inactive";

    const handleCancel = async () => {
        await cancelMutation.mutateAsync().catch(() => undefined);
        setConfirmOpen(false);
    };

    return (
        <div className="space-y-4">
            <Section title="Current Plan" description="Your active subscription and billing details.">
                {isLoading ? (
                    <BillingSkeleton />
                ) : (
                    <div className="space-y-4">
                        <div
                            className={cn(
                                "rounded-xl border p-5 flex items-start justify-between gap-4 border-dashed",
                                hasAccess ? current.bg : PLAN_META.STARTER.bg,
                                hasAccess ? current.border : PLAN_META.STARTER.border,
                            )}
                        >
                            <div className="flex flex-col gap-2">
                                <div className="flex items-center gap-2">
                                    <span
                                        className={cn(
                                            "text-2xl font-bold tracking-tight",
                                            hasAccess ? current.color : "text-neutral-600",
                                        )}
                                    >
                                        {hasAccess ? current.label : "No active plan"}
                                    </span>
                                    <span
                                        className={cn(
                                            "text-xs font-semibold px-2 py-0.5 rounded-full border",
                                            hasAccess && !isCancelling
                                                ? cn(current.bg, current.border, current.color)
                                                : "bg-neutral-100 border-neutral-200 text-neutral-500",
                                        )}
                                    >
                                        {statusLabel}
                                    </span>
                                </div>
                                <p className="text-sm text-neutral-600 font-medium">
                                    {hasAccess
                                        ? current.price
                                        : "Choose a plan to add knowledge sources and start answering customers."}
                                </p>
                                {hasAccess && subscription && (
                                    <p className="text-xs text-neutral-500 tracking-tight">
                                        {isCancelling
                                            ? `Won't renew · access until ${formatDate(subscription.endsAt)}`
                                            : `Renews on ${formatDate(subscription.endsAt)}`}
                                    </p>
                                )}
                                <p className="text-xs text-neutral-500 tracking-tight">
                                    Workspace: {workspace?.name ?? "—"}
                                </p>
                            </div>
                            <ShieldCheck
                                className={cn(
                                    "size-8 mt-1 shrink-0",
                                    hasAccess && !isCancelling ? current.color : "text-neutral-400",
                                )}
                            />
                        </div>

                        {hasAccess && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {currentFeatures.map((f) => (
                                    <div key={f} className="flex items-center gap-2 text-sm text-neutral-600">
                                        <Check className="size-4 text-[#406AAF] shrink-0" strokeWidth={3} />
                                        {f}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </Section>

            {!isLoading && !isPro && (
                <div className="rounded-2xl p-2 bg-neutral-900">
                    <div className="rounded-xl border border-neutral-700 bg-neutral-900 p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                        <div className="flex flex-col gap-1.5">
                            <div className="flex items-center gap-2">
                                <Sparkles className="size-4 text-violet-400" />
                                <span className="text-sm font-semibold text-white tracking-tight">
                                    {hasAccess ? "Upgrade to Pro" : "Choose a plan"}
                                </span>
                            </div>
                            <p className="text-xs text-neutral-400 tracking-tight max-w-sm">
                                {hasAccess
                                    ? "Unlock advanced analytics, multilingual support, voice assistant, and more for your growing team."
                                    : "Subscribe to train Velora on your website and documents and start answering customers."}
                            </p>
                        </div>
                        <Link href="/pricing">
                            <Button className="h-9 px-4 text-sm font-medium bg-white text-neutral-900 hover:bg-neutral-100 rounded-lg gap-2 shrink-0">
                                View Plans
                                <ArrowUpRight className="size-3.5" />
                            </Button>
                        </Link>
                    </div>
                </div>
            )}

            <Section
                title="Manage Subscription"
                description={
                    isCancelling
                        ? "Your subscription is cancelled and won't renew. You can subscribe again once it ends."
                        : "Change your billing plan or cancel your subscription."
                }
            >
                <div className="flex flex-wrap gap-3">
                    <Link href="/pricing">
                        <Button
                            variant="outline"
                            className="h-9 px-4 text-sm font-medium border-neutral-300 text-neutral-700 rounded-lg gap-2 hover:bg-neutral-100"
                        >
                            {hasAccess ? "Change Plan" : "View Plans"}
                            <ArrowUpRight className="size-3.5" />
                        </Button>
                    </Link>

                    {canCancel && subscription && (
                        <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
                            <DialogTrigger asChild>
                                <Button
                                    variant="outline"
                                    className="h-9 px-4 text-sm font-medium border-red-300 text-red-600 rounded-lg hover:bg-red-50"
                                >
                                    Cancel subscription
                                </Button>
                            </DialogTrigger>
                            <DialogContent
                                className="max-w-2xl rounded-2xl p-1.5 pb-5 bg-neutral-100/50 border border-neutral-500"
                                showCloseButton={false}
                            >
                                <div className="flex flex-col gap-4 relative w-full rounded-xl p-5 border border-neutral-400 bg-neutral-100">
                                    <DialogHeader>
                                        <DialogTitle className="text-neutral-600 tracking-tight font-medium">
                                            Cancel your subscription?
                                        </DialogTitle>
                                        <DialogDescription className="text-neutral-500 text-sm tracking-tight">
                                            You won&apos;t be charged again. You keep full access until{" "}
                                            {formatDate(subscription.endsAt)}, after which knowledge sources
                                            can&apos;t be added or updated.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <DialogFooter>
                                        <DialogClose asChild>
                                            <Button>Keep subscription</Button>
                                        </DialogClose>
                                        <Button
                                            onClick={handleCancel}
                                            variant="destructive"
                                            disabled={cancelMutation.isPending}
                                        >
                                            {cancelMutation.isPending && (
                                                <RotateCw className="size-3.5 animate-spin" />
                                            )}
                                            Yes, cancel
                                        </Button>
                                    </DialogFooter>
                                </div>
                            </DialogContent>
                        </Dialog>
                    )}
                </div>
            </Section>
        </div>
    );
};
