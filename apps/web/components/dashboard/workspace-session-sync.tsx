"use client";

import { useWorkspace, useCreateWorkspace } from "@/hooks/useWorkspace";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { useUserStore } from "@/store/useUserStore";
import { useUser } from "@clerk/nextjs";
import { useEffect, useRef } from "react";

export const WorkspaceSessionSync = () => {
  // Keep the user store (header name/email, profile form) in sync with Clerk.
  const { user: clerkUser } = useUser();
  const setUser = useUserStore((state) => state.setUser);

  useEffect(() => {
    if (!clerkUser) return;
    setUser({
      id: clerkUser.id,
      email: clerkUser.primaryEmailAddress?.emailAddress ?? "",
      firstName: clerkUser.firstName ?? "",
      lastName: clerkUser.lastName ?? "",
    });
  }, [clerkUser, setUser]);

  const setWorkspace = useWorkspaceStore((state) => state.setWorkspace);
  const clearWorkspace = useWorkspaceStore((state) => state.clearWorkspace);
  const { data: workspace, isSuccess, isError, error } = useWorkspace();
  const createWorkspaceMutation = useCreateWorkspace();
  const hasAttemptedCreation = useRef(false);

  useEffect(() => {
    if (isSuccess && workspace) {
      setWorkspace({
        id: workspace.id,
        name: workspace.name,
        website: workspace.website,
      });
    }
  }, [isSuccess, setWorkspace, workspace]);

  useEffect(() => {
    if (isError) {
      clearWorkspace();
      const errorMessage = error?.message?.toLowerCase() || "";
      const isNotFound = errorMessage.includes("404") || errorMessage.includes("no workspace");
      
      if (isNotFound && !hasAttemptedCreation.current && !createWorkspaceMutation.isPending && !createWorkspaceMutation.isSuccess) {
        hasAttemptedCreation.current = true;
        createWorkspaceMutation.mutate({ name: "My Workspace", website: "" });
      }
    }
    // Lists the mutation fields it reads rather than the mutation object (a
    // new object each render); hasAttemptedCreation prevents repeat creates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clearWorkspace, isError, error, createWorkspaceMutation.isPending, createWorkspaceMutation.isSuccess, createWorkspaceMutation.mutate]);

  return null;
};
