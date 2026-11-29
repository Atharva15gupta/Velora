"use client";

import {
  createWorkspace,
  fetchSetupStatus,
  fetchWorkspace,
  updateWorkspace,
} from "@/lib/api/workspace";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { useAuth } from "@clerk/nextjs";

export const useWorkspace = () => {
  const { isLoaded, isSignedIn } = useAuth();
  return useQuery({
    queryKey: ["workspace"],
    queryFn: fetchWorkspace,
    retry: false,
    gcTime: 5 * 60 * 1000,
    enabled: isLoaded && isSignedIn,
  });
};

export const useCreateWorkspace = () => {
  const queryClient = useQueryClient();
  const router = useRouter();
  const setWorkspace = useWorkspaceStore((s) => s.setWorkspace);

  return useMutation({
    mutationFn: createWorkspace,
    onSuccess: (workspace) => {
      setWorkspace({
        id: workspace.id,
        name: workspace.name,
        website: workspace.website,
      });
      queryClient.setQueryData(["workspace"], workspace);
      router.push("/dashboard");
    },
    onError: (error) => {
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (errorMessage.toLowerCase().includes("already have a workspace")) {
        queryClient.invalidateQueries({ queryKey: ["workspace"] });
        router.push("/dashboard");
      } else {
        toast.error(`Workspace creation error: ${errorMessage}`);
      }
    },
  });
};

export const useUpdateWorkspace = () => {
  const queryClient = useQueryClient();
  const setWorkspace = useWorkspaceStore((s) => s.setWorkspace);

  return useMutation({
    mutationFn: updateWorkspace,
    onSuccess: (workspace) => {
      if (workspace) {
        setWorkspace({ id: workspace.id, name: workspace.name, website: workspace.website });
        queryClient.setQueryData(["workspace"], workspace);
      }
    },
    onError: (error) => {
      toast.error(`Failed to update workspace: ${error instanceof Error ? error.message : String(error)}`);
    },
  });
};

/** Real setup progress for the Get Started checklist. */
export const useSetupStatus = (workspaceId?: string) => {
  return useQuery({
    queryKey: ["setup-status", workspaceId],
    queryFn: () => fetchSetupStatus(workspaceId!),
    enabled: !!workspaceId,
    retry: false,
  });
};
