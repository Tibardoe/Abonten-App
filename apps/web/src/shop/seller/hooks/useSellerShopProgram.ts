"use client";

import { getShopProgram } from "@/actions/shop/getShopProgram";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { answerOrThrow } from "@abonten/core/envelopeFailure";
import { useQuery } from "@tanstack/react-query";

/**
 * Whether the Shop is on for the signed-in person, asked only when
 * `enabled` (the Manage menu asks when it is first opened, so no page pays
 * for it). Fails closed: nothing is shown until the answer says "on".
 */
export function useSellerShopProgram(enabled: boolean) {
  const { data: user } = useCurrentUser();
  return useQuery({
    queryKey: ["shop", "seller", "program", user?.id ?? null],
    enabled: enabled && !!user?.id,
    queryFn: async () => {
      const res = answerOrThrow(await getShopProgram());
      return res.status === 200 ? res.data : null;
    },
    staleTime: 5 * 60 * 1000,
  });
}
