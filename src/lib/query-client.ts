import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { parseApiError } from "@/lib/api-error";
import { reportApiError } from "@/lib/report-api-error";

export const queryClient = new QueryClient({
  // Every failed query or mutation shows its error in the notification bar.
  queryCache: new QueryCache({ onError: (error) => reportApiError(error) }),
  mutationCache: new MutationCache({ onError: (error) => reportApiError(error) }),
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 10,
      retry: (failureCount, error) => {
        const status = parseApiError(error).status;
        if (status === 401 || status === 403) return false;
        return failureCount < 2;
      },
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: false,
    },
  },
});
