import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/frontend/data/api-client";

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Data loaded by the server stays fresh for 30 seconds, so the browser does not load it twice.
        staleTime: 30_000,
        // Try again after a connection or server problem, but not after "not allowed" or "not found".
        retry: (failures, error) => failures < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
        // Do not wait for an internet connection. The site also runs on localhost without one.
        networkMode: "always",
      },
      // Fail straight away when offline, instead of sending an order later without asking.
      mutations: { networkMode: "always" },
    },
  });
}

let browserQueryClient: QueryClient | undefined;

export function getQueryClient() {
  // Every server request gets its own cache, so two visitors can never share data.
  if (typeof window === "undefined") return makeQueryClient();
  browserQueryClient ??= makeQueryClient();
  return browserQueryClient;
}
