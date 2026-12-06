import { useMutation } from "@tanstack/react-query";

type UseSubmitOnboardingAnswerMutationParams = {
  answer: string;
  step: string;
};

const useSubmitOnboardingAnswerMutation = () => {
  return useMutation({
    mutationFn: async (_params: UseSubmitOnboardingAnswerMutationParams) => {
      return Promise.resolve({ status: 200 });
    },
  });
};

export default useSubmitOnboardingAnswerMutation;
