"use client";

import { updateUser } from "@/lib/api/auth";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { useUserStore } from "@/store/useUserStore";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useClerk, useUser } from "@clerk/nextjs";

// Sign-in and sign-up are handled by Clerk's hosted components
// (app/(auth)/sign-in and sign-up), so only logout and profile updates live here.

export const useLogout = () => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const clearUser = useUserStore((s) => s.clearUser);
  const clearWorkspace = useWorkspaceStore((s) => s.clearWorkspace);
  const { signOut } = useClerk();

  return useMutation({
    mutationFn: async () => {
      await signOut();
    },
    onSuccess: () => {
      clearUser();
      clearWorkspace();
      queryClient.removeQueries({ queryKey: ["user"] });
      queryClient.removeQueries({ queryKey: ["workspace"] });
      router.push("/sign-in");
    },
    onError: (error) => {
      toast.error(
        `Logout error: ${error instanceof Error ? error.message : String(error)}`
      );
      clearUser();
      clearWorkspace();
      queryClient.removeQueries({ queryKey: ["user"] });
      queryClient.removeQueries({ queryKey: ["workspace"] });
      router.push("/sign-in");
    },
  });
}

export const useUpdateUser = () => {
  const queryClient = useQueryClient();
  const setUser = useUserStore((s) => s.setUser);
  const { user: clerkUser } = useUser();

  return useMutation({
    mutationFn: async (payload: { firstName: string; lastName: string; email?: string }) => {
      // First update Clerk, as it's the source of truth
      if (clerkUser) {
        await clerkUser.update({
          firstName: payload.firstName,
          lastName: payload.lastName,
        });

        // Return optimistic data since webhook will update the backend
        return {
          id: clerkUser.id,
          firstName: payload.firstName,
          lastName: payload.lastName,
          // Email changes need Clerk's verification flow, so keep the real one.
          email: clerkUser.primaryEmailAddress?.emailAddress || payload.email || "",
        };
      }

      // Fallback if Clerk isn't initialized (shouldn't happen)
      return updateUser(payload);
    },
    onSuccess: (user) => {
      if (user) {
        setUser({ id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName });
        queryClient.setQueryData(["user"], user);
      }
    },
    onError: (error) => {
      toast.error(`Failed to update profile: ${error instanceof Error ? error.message : String(error)}`);
    },
  });
};
