import type { Metadata } from "next";
import { BillingTab } from "@/components/dashboard/settings/billing-tab";

export const metadata: Metadata = {
  title: "Billing",
  description: "Manage your subscription, view limits, and invoices.",
};

// Same billing UI as Settings → Plans & Billing, in the Settings page frame.
const BillingPage = () => {
  return (
    <div className="w-full h-full flex flex-col gap-6 p-6 md:p-8 lg:p-12 pb-24 max-w-6xl mx-auto overflow-y-auto no-scrollbar">
      <div className="rounded-2xl w-full p-2 max-w-6xl h-fit bg-neutral-500/10 pb-6">
        <div className="flex flex-col gap-2 w-full h-full border border-neutral-300 rounded-xl p-5 bg-white/60">
          <span className="text-2xl font-semibold tracking-tight text-[#406AAF]">
            Billing & Plans
          </span>
          <span className="text-sm text-neutral-500 tracking-tight leading-relaxed">
            Review your current plan, when it renews, and change or cancel
            your subscription.
          </span>
        </div>
      </div>
      <BillingTab />
    </div>
  );
};

export default BillingPage;
