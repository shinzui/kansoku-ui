import type { UserProfile } from "@kansoku-ui/api"

/**
 * The region for one user's activity charts, below the identity cards and above the event history.
 * It is empty until kansoku can select one user on metric routes (its IR-18);
 * `docs/plans/32-enrich-the-user-profile-with-per-user-activity-charts.md` fills it and keeps these
 * props.
 */
export function ProfileInsights(_props: { userId: string; profile: UserProfile }) {
  return null
}
