export type StepAction = {
  label: string;
  href: string;
};

/** Setup progress reported by the backend (GET /workspace/:id/setup-status). */
export type SetupStatus = {
  knowledgeSourcesAdded: boolean;
  widgetCustomized: boolean;
  widgetInstalled: boolean;
  conversationsReceived: boolean;
};

export type Step = {
  id: string;
  title: string;
  description: string;
  points: string[];
  /**
   * What marks the step done: a flag from the backend's setup status, or —
   * for steps with no data to check — having opened the given page.
   */
  completedBy: keyof SetupStatus | { visitedRoute: string };
  actions: StepAction[];
};
