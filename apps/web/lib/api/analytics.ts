import { axiosInstance } from "../axios";

export const getAnalytics = async (workspaceId: string, days: string) => {
  // Send the browser's time zone so busiest hour/day and daily trends are
  // bucketed in the user's local time rather than the server's.
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const params = new URLSearchParams({ days, tz: timeZone });
  const { data } = await axiosInstance.get(
    `workspace/${workspaceId}/analytics?${params}`,
  );
  return data;
};
