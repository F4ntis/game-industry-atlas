import type { Metadata } from "next";
import { isDatabaseConfigured } from "@gia/database";
import { getGameProfile, getOrganizationProfile } from "@gia/database/profiles";
import {
  GameProfileView,
  OrganizationProfileView,
  ProfileUnavailable,
} from "@/components/dashboard/profile-page";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type ProfilePageProps = {
  params: Promise<{ section: string; recordId: string }>;
};

export async function generateMetadata({ params }: ProfilePageProps): Promise<Metadata> {
  const { section } = await params;
  const label = section === "games"
    ? "Game profile"
    : section === "developers"
      ? "Developer profile"
      : section === "publishers"
        ? "Publisher profile"
        : "Organization profile";
  return { title: label + " · GAME INDUSTRY ATLAS" };
}

export default async function EntityProfileRoute({ params }: ProfilePageProps) {
  const { section, recordId } = await params;
  if (!["games", "developers", "publishers", "organizations"].includes(section)) {
    return <ProfileUnavailable reason="not_found" />;
  }
  if (!isDatabaseConfigured()) {
    return <ProfileUnavailable reason="database" />;
  }

  let gameProfile = null;
  let organizationProfile = null;

  try {
    if (section === "games") {
      gameProfile = await getGameProfile(recordId);
    } else {
      const requiredRole = section === "developers"
        ? "developer"
        : section === "publishers"
          ? "publisher"
          : undefined;
      organizationProfile = await getOrganizationProfile(recordId, requiredRole);
    }
  } catch {
    return <ProfileUnavailable reason="database" />;
  }

  if (section === "games") {
    return gameProfile
      ? <GameProfileView profile={gameProfile} />
      : <ProfileUnavailable reason="not_found" />;
  }

  return organizationProfile
    ? <OrganizationProfileView profile={organizationProfile} />
    : <ProfileUnavailable reason="not_found" />;
}
