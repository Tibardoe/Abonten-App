import { api } from "@/lib/api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

// "Last time": which earlier event this one follows (docs/architecture/
// event-videos-and-last-time.md). The organizer's earlier events come with
// the likeliest first.

const key = (eventId: string) =>
  ["mobile", "organizer", "previous-edition", eventId] as const;

export function usePreviousEditionOptions(eventId: string) {
  return useQuery({
    queryKey: key(eventId),
    enabled: !!eventId,
    queryFn: () => api.organizer.previousEditionOptions(eventId),
  });
}

export function useSetPreviousEdition(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (previousEventId: string | null) =>
      api.organizer.setPreviousEdition(eventId, previousEventId),
    onSuccess: (res) => {
      if (res.status === 200) {
        qc.invalidateQueries({ queryKey: key(eventId) });
        qc.invalidateQueries({ queryKey: ["mobile", "event-editions"] });
      }
    },
  });
}
