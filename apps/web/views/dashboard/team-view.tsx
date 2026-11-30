"use client";

import { useUserStore } from "@/store/useUserStore";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { getAvatarColors } from "@/lib/getAvatarColors";
import { Button } from "@workspace/ui/components/button";
import { Section } from "@/components/dashboard/settings/section";
import { UserPlus } from "lucide-react";

// Team collaboration isn't available yet (one owner per workspace; it's
// listed as an upcoming Pro feature), so this shows the current member and
// a disabled invite button instead of a button that does nothing.
export const TeamView = () => {
  const { user } = useUserStore();
  const { workspace } = useWorkspaceStore();
  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") || "You";

  return (
    <div className="w-full h-full flex flex-col gap-6 p-6 md:p-8 lg:p-12 pb-24 max-w-6xl mx-auto overflow-y-auto no-scrollbar">
      <div className="rounded-2xl w-full p-2 max-w-6xl h-fit bg-neutral-500/10 pb-6">
        <div className="flex flex-col gap-2 w-full h-full border border-neutral-300 rounded-xl p-5 bg-white/60">
          <span className="text-2xl font-semibold tracking-tight text-[#406AAF]">
            Team Collaboration
          </span>
          <span className="text-sm text-neutral-500 tracking-tight leading-relaxed">
            Manage who has access to {workspace?.name ?? "your workspace"}.
            Inviting teammates is coming soon with the Pro plan.
          </span>
        </div>
      </div>

      <Section
        title="Team Members"
        description="You are currently the only member of this workspace."
      >
        <div className="flex items-center justify-between gap-4 rounded-xl border border-dashed border-neutral-300 bg-white/80 p-4">
          <div className="flex items-center gap-3">
            <div
              className={`rounded-full text-sm size-10 font-bold border ${getAvatarColors(user?.id ?? "owner")} flex justify-center items-center`}
            >
              {displayName.charAt(0).toUpperCase()}
            </div>
            <div className="flex flex-col">
              <span className="font-semibold text-sm tracking-tight text-neutral-700">
                {displayName}
              </span>
              <span className="text-xs tracking-tight text-neutral-500">
                {user?.email ?? ""}
              </span>
            </div>
          </div>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full border bg-[#406AAF]/10 border-[#406AAF]/30 text-[#406AAF]">
            Owner
          </span>
        </div>

        <Button
          disabled
          className="h-9 px-4 text-sm font-medium bg-[#406AAF] hover:bg-[#406AAF] rounded-lg gap-2 w-fit"
        >
          <UserPlus className="size-4" />
          Invite Member · Coming soon
        </Button>
      </Section>
    </div>
  );
};
