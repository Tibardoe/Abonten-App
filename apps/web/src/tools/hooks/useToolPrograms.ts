"use client";

import { getToolPrograms } from "@/actions/tools/getToolPrograms";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { DEFAULT_TOOL_PROGRAMS } from "@abonten/core/tools/rules";
import { useQuery } from "@tanstack/react-query";
import { toolKeys } from "../toolKeys";

/**
 * Which business tools are open to this visitor (signed in or not). Asked
 * once and kept for five minutes, so the page sections that show a tool's
 * output (Updates, links and questions, a waiting list, Sponsored cards)
 * cost nothing more while every tool is off. Fails closed: until the
 * answer arrives, every tool reads as off.
 */
export function useToolPrograms({
  enabled = true,
}: { enabled?: boolean } = {}) {
  const { data: user, isPending: userPending } = useCurrentUser();
  const query = useQuery({
    queryKey: toolKeys.programs(user?.id ?? null),
    enabled: enabled && !userPending,
    queryFn: async () => (await getToolPrograms()).data,
    staleTime: 5 * 60 * 1000,
  });
  return {
    ...query,
    signedIn: !!user?.id,
    programs: query.data ?? DEFAULT_TOOL_PROGRAMS,
    ready: query.isSuccess,
  };
}
