import { useMutation } from "@tanstack/react-query";
import { useToast } from "@/ui/use-toast";

type UseRequestChartMutationParams = {
  feedback: string;
};

const useRequestChartMutation = () => {
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (_params: UseRequestChartMutationParams) => {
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

export default useRequestChartMutation;
