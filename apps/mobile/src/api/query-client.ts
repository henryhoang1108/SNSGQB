import { QueryClient } from "@tanstack/react-query";
export const queryClient = new QueryClient({ defaultOptions: {
  queries: { networkMode: "always", staleTime: 30_000, gcTime: 24 * 60 * 60_000, retry: 1, refetchOnWindowFocus: false, refetchOnReconnect: true },
  mutations: { networkMode: "always", retry: false },
} });
