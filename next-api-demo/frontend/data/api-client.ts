// Every browser request to our own API goes through this function, so errors look the same everywhere.
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

type ApiRequestOptions = { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: object; signal?: AbortSignal };

export async function apiRequest<T>(url: string, { method = "GET", body, signal }: ApiRequestOptions = {}): Promise<T> {
  const isFile = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      signal,
      cache: "no-store",
      headers: body && !isFile ? { "Content-Type": "application/json" } : undefined,
      body: isFile ? body : body && JSON.stringify(body),
    });
  } catch (error) {
    // A cancelled request is not a failure, so TanStack Query needs to see the original error.
    if (signal?.aborted) throw error;
    throw new ApiError("Could not reach the server. Check your connection and try again.", 0);
  }
  const data = await response.json().catch(() => null) as (T & { error?: string }) | null;
  if (!response.ok || !data) throw new ApiError(data?.error || "Something went wrong. Please try again.", response.status);
  return data;
}
