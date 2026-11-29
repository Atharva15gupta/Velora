import { create } from "zustand";
import { persist } from "zustand/middleware";

interface WidgetSessionStore {
  customerId: string | null;
  conversationId: string | null;
  // Signed token from the backend proving this browser owns `customerId`.
  sessionToken: string | null;
  setCustomerId: (id: string | null) => void;
  setConversationId: (id: string | null) => void;
  setSession: (session: {
    customerId: string | null;
    conversationId: string | null;
    sessionToken?: string | null;
  }) => void;
}

export const useWidgetSessionStore = create<WidgetSessionStore>()(
  persist(
    (set) => ({
      customerId: null,
      conversationId: null,
      sessionToken: null,
      setCustomerId: (id) => set({ customerId: id }),
      setConversationId: (id) => set({ conversationId: id }),
      setSession: ({ customerId, conversationId, sessionToken }) =>
        set((state) => ({
          customerId,
          conversationId,
          // Clearing the customer clears the token; otherwise keep it unless a new one is given.
          sessionToken: customerId
            ? (sessionToken ?? state.sessionToken)
            : null,
        })),
    }),
    {
      name: "widget-session", // localStorage key
    }
  )
);
