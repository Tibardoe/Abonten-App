import { supabase } from "@/lib/supabase";
import { useQuery } from "@tanstack/react-query";

// Whether the organizer's event is booked directly with them
// (docs/architecture/book-directly.md): nothing is sold on Abonten, so the
// promo code, free ticket and promoter commission screens have nothing to
// act on. A plain read the owner (or a team member) is allowed by the event
// rules. Unknown (loading, offline, failed) counts as "no": the rows stay.
export function useEventBookedDirectly(eventId: string): boolean {
  const q = useQuery({
    queryKey: ["mobile", "organizer", "event-booked-directly", eventId],
    enabled: !!eventId,
    staleTime: 60_000,
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase
        .from("event")
        .select("booking_url")
        .eq("id", eventId)
        .maybeSingle();
      if (error) throw error;
      return !!data?.booking_url;
    },
  });
  return q.data === true;
}
