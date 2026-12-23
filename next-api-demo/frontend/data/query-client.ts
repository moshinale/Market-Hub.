import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/frontend/data/api-client";

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Data loaded by the server stays fresh for 60 seconds, so the browser does not load it twice.
        staleTime: 60_000,
        // How long data nobody is using stays in memory before it is deleted. The default is 5 minutes.
        // Development uses 20 seconds so the deleting can be watched live in the console.
        gcTime: process.env.NODE_ENV === "development" ? 20_000 : 5 * 60_000,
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

// Development only: prints when data enters the cache, is loaded, and is deleted.
function logCacheLife(client: QueryClient) {
  const loadedAt = new Map<string, number>();
  // The numbers in the messages come from the real settings, so they can never be out of date.
  const seconds = (milliseconds: unknown) => Number(milliseconds) / 1000;
  client.getQueryCache().subscribe((event) => {
    const key = JSON.stringify(event.query.queryKey);
    const stale = seconds(client.getDefaultOptions().queries?.staleTime);
    const gc = seconds(event.query.gcTime);
    if (event.type === "added") console.log(`[cache] added    ${key}`);
    if (event.type === "updated" && event.action.type === "success") {
      loadedAt.set(key, Date.now());
      console.log(`[cache] loaded   ${key} - fresh for ${stale}s (staleTime), then stale`);
    }
    // The delete timer starts when the last screen using the data goes away.
    if (event.type === "observerRemoved" && event.query.getObserversCount() === 0) {
      console.log(`[cache] UNUSED   ${key} - no screen uses it now, delete timer started: ${gc}s (gcTime)`);
    }
    if (event.type === "observerAdded" && event.query.getObserversCount() === 1) {
      console.log(`[cache] IN USE   ${key} - a screen uses it, delete timer stopped`);
    }
    if (event.type === "removed") {
      console.log(`[cache] DELETED  ${key} - unused for ${gc}s (gcTime), ${Math.round((Date.now() - (loadedAt.get(key) ?? Date.now())) / 1000)}s after it was loaded`);
      loadedAt.delete(key);
    }
  });
}

let browserQueryClient: QueryClient | undefined;

export function getQueryClient() {
  // Every server request gets its own cache, so two visitors can never share data.
  if (typeof window === "undefined") return makeQueryClient();
  if (!browserQueryClient) {
    browserQueryClient = makeQueryClient();
    if (process.env.NODE_ENV === "development") logCacheLife(browserQueryClient);
  }
  return browserQueryClient;
}
