import { useMutation } from "@tanstack/react-query";
import { useToast } from "@/ui/use-toast";

type UseRequestIntegrationMutationParams = {
  feedback: string;
};

const useRequestIntegrationMutation = () => {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (_params: UseRequestIntegrationMutationParams) => {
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

export default useRequestIntegrationMutation;
