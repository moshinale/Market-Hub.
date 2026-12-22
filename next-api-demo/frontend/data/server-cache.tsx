import "server-only";

import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { makeQueryClient } from "@/frontend/data/query-client";

// Pages put database results into this cache under the same keys the browser uses.
export { makeQueryClient as createServerCache };

// Sends the cache to the browser with the page, so the first view needs no extra request.
export function WithServerCache({ cache, children }: { cache: ReturnType<typeof makeQueryClient>; children: ReactNode }) {
  return <HydrationBoundary state={dehydrate(cache)}>{children}</HydrationBoundary>;
}
