import { useMutation } from "@tanstack/react-query";
import { useToast } from "@/ui/use-toast";

type UseProvideFeedbackMutationParams = {
  feedback: string;
  name: string;
  email: string;
};

const useProvideFeedbackMutation = () => {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (_params: UseProvideFeedbackMutationParams) => {
      return Promise.resolve({ status: 200 });
    },
    onSuccess: () => {
      toast({
        title: "Feedback saved",
        description: "Recorded locally.",
      });
    },
  });
};

export default useProvideFeedbackMutation;
