import type { Metadata } from "next";
import { TeamView } from "@/views/dashboard/team-view";

export const metadata: Metadata = {
  title: "Team Collaboration",
  description: "Manage your team members and roles.",
};

const TeamPage = () => {
  return <TeamView />;
};

export default TeamPage;
