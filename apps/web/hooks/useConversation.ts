import {
  deleteConversation,
  getAllConversations,
  getConversationStatus,
  updateConversationStatus,
} from "@/lib/api/conversation";
import {
  InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useTransitionRouter } from "next-view-transitions";
import { toast } from "sonner";

type ConversationsPage = Awaited<ReturnType<typeof getAllConversations>>;

/** Conversations for the inbox, fetched a page at a time as the list scrolls. */
export const useGetConversations = (workspaceId: string, status: string) => {
  return useInfiniteQuery({
    queryKey: ["conversations", workspaceId, status],
    queryFn: ({ pageParam }) =>
      getAllConversations(workspaceId, status, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage: ConversationsPage) =>
      lastPage.nextCursor ?? undefined,
    enabled: !!workspaceId,
    retry: false,
    gcTime: 5 * 60 * 1000,
  });
};

export const useConversationStatus = (conversationId: string) => {
  return useQuery({
    queryKey: ["conversationStatus", conversationId],
    queryFn: () => getConversationStatus(conversationId),
    enabled: !!conversationId,
    retry: false,
    gcTime: 5 * 60 * 1000,
  });
};

export const useUpdateConversationStatus = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      conversationId,
      status,
    }: {
      conversationId: string;
      status: string;
    }) => updateConversationStatus(conversationId, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
      queryClient.invalidateQueries({ queryKey: ["conversationStatus"] });
    },
    onError: (error) => {
      toast.error(
        `Error updating conversation status: ${error instanceof Error ? error.message : String(error)}`
      );
    },
  });
};

export const useDeleteConversation = () => {
  const queryClient = useQueryClient();
  const router = useTransitionRouter();
  return useMutation({
    mutationFn: (conversationId: string) => deleteConversation(conversationId),
    onSuccess: (_data, conversationId) => {
      // Drop the deleted conversation from every cached inbox page.
      queryClient.setQueriesData<InfiniteData<ConversationsPage>>(
        { queryKey: ["conversations"] },
        (oldData) => {
          if (!oldData?.pages) return oldData;
          return {
            ...oldData,
            pages: oldData.pages.map((page) => ({
              ...page,
              conversations: page.conversations.filter(
                (conversation) =>
                  (conversation as { id?: string }).id !== conversationId,
              ),
            })),
          };
        },
      );
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
      queryClient.removeQueries({
        queryKey: ["conversationStatus", conversationId],
      });
      queryClient.removeQueries({ queryKey: ["messages"], exact: false });
      router.push("/dashboard/inbox");
    },
    onError: (error) => {
      toast.error(
        `Error deleting conversation: ${error instanceof Error ? error.message : String(error)}`
      );
    },
  });
};
