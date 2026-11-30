import {
  cancelSubscription,
  createCheckoutSession,
  getSubscriptionDetails,
} from "@/lib/api/subscription";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

export const useSubscription = () => {
  return useQuery({
    queryKey: ["subscription"],
    queryFn: getSubscriptionDetails,
    retry: false,
    gcTime: 5 * 60 * 1000,
  });
};

export const useCreateCheckout = () => {
  return useMutation({
    mutationFn: createCheckoutSession,
    onError: (error) => {
      toast.error(
        `Failed to start checkout: ${error instanceof Error ? error.message : String(error)}`
      );
    },
  });
};

export const useCancelSubscription = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: cancelSubscription,
    onSuccess: (subscription) => {
      queryClient.setQueryData(["subscription"], subscription);
      queryClient.invalidateQueries({ queryKey: ["subscription"] });
      toast.success("Subscription cancelled. You keep access until the end of this billing period.");
    },
    onError: (error) => {
      toast.error(
        `Couldn't cancel subscription: ${error instanceof Error ? error.message : String(error)}`
      );
    },
  });
};
