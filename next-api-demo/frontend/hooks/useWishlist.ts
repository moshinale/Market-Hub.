"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/frontend/data/api-client";
import { wishlistQuery } from "@/frontend/data/queries";
import type { StoreUser } from "@/shared/types/store";

const noIds: number[] = [];
const change = (ids: number[], productId: number, saved: boolean) => {
  const others = ids.filter((id) => id !== productId);
  return saved ? [productId, ...others] : others;
};

export function useWishlist(user: StoreUser) {
  const queryClient = useQueryClient();
  const { queryKey, ...options } = wishlistQuery(user?.role === "customer" ? user.id : null);
  const { data: productIds = noIds } = useQuery({ ...options, queryKey });

  const toggle = useMutation({
    mutationFn: ({ productId, saved }: { productId: number; saved: boolean }) =>
      apiRequest(`/api/wishlist/${productId}`, { method: saved ? "PUT" : "DELETE" }),
    // Fill the heart at once, and undo it if the server says no.
    onMutate: async ({ productId, saved }) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, (ids = noIds) => change(ids, productId, saved));
    },
    onError: (_error, { productId, saved }) => {
      queryClient.setQueryData(queryKey, (ids = noIds) => change(ids, productId, !saved));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });

  return { productIds, toggle };
}
