import { api } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { opensAsOwnAccount } from "@abonten/core/notifications/ownAccountNotice";
import type { NotificationData } from "@abonten/types/notificationType";
import { actingUserId, chooseActingTeam, getActingTeamId } from "./actingTeam";
import { resetAccountQueries } from "./useTeams";

/**
 * A notice about a team's listing or money (a member's copy carries the
 * team) opens managing as that team, as long as the person still runs it;
 * a person's own money or shop notice (no team) opens managing as the
 * person. Best-effort: on any failure the screen opens as it would have.
 */
export async function manageAsNoticeTeam(
  data: NotificationData | null | undefined,
): Promise<void> {
  const teamId = data?.team_id;
  const userId = actingUserId();
  if (!userId) return;
  if (!teamId && opensAsOwnAccount(data?.kind) && getActingTeamId()) {
    chooseActingTeam(userId, null);
    resetAccountQueries(queryClient);
    return;
  }
  if (!teamId || getActingTeamId() === teamId) return;
  try {
    const res = await api.teams.acting();
    if (res.status !== 200 || !res.data) return;
    const team = res.data.teams.find((t) => t.id === teamId);
    if (!team) return;
    chooseActingTeam(userId, {
      teamId: team.id,
      name: team.name,
      role: team.role,
    });
    resetAccountQueries(queryClient);
  } catch {
    // Opens as the person; the screen says what they can do there.
  }
}
