import type { ProfileLink } from "@/types";

/** An application row as the API returns it: the profiles it is linked to. */
type LinkedRow = { profileLinks?: ProfileLink[] };

/** True when the application is linked to this customer profile, in any slot. */
export function linkTo(item: LinkedRow, profileId: string): boolean {
  return (item.profileLinks ?? []).some((link) => link.profileId === profileId);
}

/** The version this application was filled from for the profile, when it has been submitted. */
export function linkVersion(item: LinkedRow, profileId: string): number | undefined {
  return (item.profileLinks ?? []).find((link) => link.profileId === profileId)?.versionNo ?? undefined;
}
