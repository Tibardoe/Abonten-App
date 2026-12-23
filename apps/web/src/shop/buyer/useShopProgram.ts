"use client";

import { getShopProgram } from "@/actions/shop/getShopProgram";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { DEFAULT_SHOP_PROGRAM } from "@abonten/core/shop/rules";
import { useQuery } from "@tanstack/react-query";

export const SHOP_PROGRAM_KEY = ["shop", "program"] as const;

// Whether the Shop is open to this visitor (programme on, in its audience).
// Asked only where a shop surface is about to show (a menu opened, a page
// section), never on every page.
export function useShopProgram({ enabled = true }: { enabled?: boolean } = {}) {
  const { data: user, isPending: userPending } = useCurrentUser();
  const query = useQuery({
    queryKey: [...SHOP_PROGRAM_KEY, user?.id ?? null],
    enabled: enabled && !userPending,
    queryFn: async () => (await getShopProgram()).data,
    staleTime: 5 * 60 * 1000,
  });
  return {
    ...query,
    program: query.data ?? { ...DEFAULT_SHOP_PROGRAM, enabled: false },
    ready: query.isSuccess,
  };
}
