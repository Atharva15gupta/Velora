"use client";

import { getVisitedRoutesStorageKey } from "@/constants/getStarted.constants";
import { useWorkspaceStore } from "@/store/useWorkspaceStore";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

const normalizePathname = (pathname: string) => {
  const withoutQuery = pathname.split("?")[0] ?? pathname;
  const withoutHash = withoutQuery.split("#")[0] ?? withoutQuery;
  if (withoutHash.length > 1 && withoutHash.endsWith("/")) {
    return withoutHash.slice(0, -1);
  }
  return withoutHash || "/";
};

export const RouteVisitTracker = () => {
  const pathname = usePathname();
  const workspaceId = useWorkspaceStore((state) => state.workspace?.id);

  useEffect(() => {
    if (!workspaceId) return;

    const storageKey = getVisitedRoutesStorageKey(workspaceId);
    const normalizedPath = normalizePathname(pathname);
    const saved = localStorage.getItem(storageKey);

    let visited = new Set<string>();
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as string[];
        if (Array.isArray(parsed)) {
          visited = new Set(parsed);
        }
      } catch {
        visited = new Set<string>();
      }
    }

    if (!visited.has(normalizedPath)) {
      visited.add(normalizedPath);
      localStorage.setItem(storageKey, JSON.stringify(Array.from(visited)));
    }
  }, [pathname, workspaceId]);

  return null;
};
