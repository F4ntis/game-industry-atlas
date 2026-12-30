import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  ExternalLink,
  Gamepad2,
  Globe2,
  MapPin,
  Network,
  ShieldCheck,
} from "lucide-react";
import type {
  GameProfile,
  OrganizationProfile,
  ProfileSource,
} from "@gia/database/profiles";

function EvidenceSource({ source }: { source: ProfileSource }) {
  return (
    <a
      href={source.evidenceUrl}
      target="_blank"
      rel="noreferrer"
      className="inline-flex max-w-full items-center gap-1.5 text-[9px] text-zinc-600 transition hover:text-zinc-300"
    >
      <span className="truncate">{source.sourceName}</span>
      <ExternalLink className="size-3 shrink-0" />
    </a>
  );
}

function Fact({
  label,
  value,
}: {
  label: string;
  value: string | null | undefined;
}) {
  return (
    <div className="min-w-0">
      <div className="text-[9px] font-semibold tracking-[0.12em] text-zinc-600">{label}</div>
      <div className="mt-1 break-words text-[11px] leading-relaxed text-zinc-300">{value || "Not recorded"}</div>
    </div>
  );
}

function EmptyState({ children }: { children: string }) {
  return (
    <div className="rounded-lg border border-dashed border-white/[0.07] px-4 py-5 text-[10px] leading-relaxed text-zinc-600">
      {children}
    </div>
  );
}

function ProfileHeader({
  eyebrow,
  title,
  subtitle,
  backHref,
  backLabel,
  status,
  tags = [],
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  backHref: string;
  backLabel: string;
  status: string;
  tags?: string[];
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#101013]">
      <div className="h-px bg-gradient-to-r from-[#c92d33]/80 via-[#c92d33]/20 to-transparent" />
      <div className="p-5 sm:p-7">
        <Link href={backHref} className="mb-5 inline-flex items-center gap-1.5 text-[10px] text-zinc-600 transition hover:text-zinc-300">
          <ArrowLeft className="size-3" /> {backLabel}
        </Link>
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2 text-[9px] font-semibold tracking-[0.18em] text-[#e25a60]">
              <ShieldCheck className="size-3.5" /> {eyebrow}
            </div>
            <h1 className="break-words text-[27px] font-semibold tracking-[-0.045em] text-white sm:text-[36px]">{title}</h1>
            <p className="mt-2 text-[11px] text-zinc-500">{subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md border border-white/[0.08] bg-white/[0.025] px-2.5 py-1.5 text-[9px] font-medium text-zinc-400">
              {status.replaceAll("_", " ")}
            </span>
            {tags.map((tag) => (
              <span key={tag} className="rounded-md border border-red-500/15 bg-red-500/[0.05] px-2.5 py-1.5 text-[9px] text-red-200/75">
                {tag.replaceAll("_", " ")}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Panel({
  eyebrow,
  title,
  icon,
  children,
}: {
  eyebrow: string;
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-xl border border-white/[0.07] bg-[#101013] p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-2">
        <span className="text-zinc-500">{icon}</span>
        <div>
          <div className="text-[8px] font-semibold tracking-[0.16em] text-zinc-600">{eyebrow}</div>
          <h2 className="mt-0.5 text-[12px] font-semibold text-zinc-200">{title}</h2>
        </div>
      </div>
      {children}
    </section>
  );
}

export function OrganizationProfileView({ profile }: { profile: OrganizationProfile }) {
  const preferredDirectory = profile.roles.includes("developer") ? "/developers" : "/publishers";
  const locationSummary = profile.locations.length
    ? profile.locations.map((location) => [location.cityName, location.countryName].filter(Boolean).join(", ")).filter(Boolean).join(" · ")
    : "No public, rights-cleared office location";
  return (
    <div className="space-y-5">
      <ProfileHeader
        eyebrow="ORGANIZATION PROFILE"
        title={profile.displayName}
        subtitle={[profile.unitType.replaceAll("_", " "), profile.legalName].filter(Boolean).join(" · ")}
        backHref={preferredDirectory}
        backLabel="Back to organization directory"
        status={profile.operatingStatus}
        tags={profile.roles}
      />

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="rounded-xl border border-white/[0.07] bg-[#101013] p-4">
          <div className="text-[8px] font-semibold tracking-[0.15em] text-zinc-600">FOUNDED</div>
          <div className="mt-2 flex items-center gap-2 text-[14px] font-semibold text-zinc-200">
            <CalendarDays className="size-3.5 text-zinc-600" /> {profile.foundedOn ?? "Not recorded"}
          </div>
        </div>
        <div className="rounded-xl border border-white/[0.07] bg-[#101013] p-4">
          <div className="text-[8px] font-semibold tracking-[0.15em] text-zinc-600">PUBLIC LOCATIONS</div>
          <div className="mt-2 flex items-center gap-2 text-[14px] font-semibold text-zinc-200">
            <MapPin className="size-3.5 text-zinc-600" /> {profile.locations.length.toLocaleString("en-US")}
          </div>
          <div className="mt-1 truncate text-[9px] text-zinc-600">{locationSummary}</div>
        </div>
        <div className="rounded-xl border border-white/[0.07] bg-[#101013] p-4">
          <div className="text-[8px] font-semibold tracking-[0.15em] text-zinc-600">SOURCE-BACKED GAME CREDITS</div>
          <div className="mt-2 flex items-center gap-2 text-[14px] font-semibold text-zinc-200">
            <Gamepad2 className="size-3.5 text-zinc-600" /> {profile.gameCredits.length.toLocaleString("en-US")}
          </div>
          <div className="mt-1 text-[9px] text-zinc-600">Publicly attributable credits</div>
        </div>
        <div className="rounded-xl border border-white/[0.07] bg-[#101013] p-4">
          <div className="text-[8px] font-semibold tracking-[0.15em] text-zinc-600">LAST FIELD REVIEW</div>
          <div className="mt-2 text-[12px] font-semibold text-zinc-200">
            {profile.lastVerifiedAt ? new Date(profile.lastVerifiedAt).toLocaleDateString("en-GB") : "Not recorded"}
          </div>
          <div className="mt-1 text-[9px] text-zinc-600">Approved source-backed fields</div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.7fr)]">
        <Panel eyebrow="OVERVIEW" title="About this organization" icon={<Building2 className="size-4" />}>
          {profile.description ? (
            <p className="whitespace-pre-line text-[11px] leading-[1.8] text-zinc-400">{profile.description}</p>
          ) : (
            <EmptyState>No approved, rights-cleared description is available for this organization yet.</EmptyState>
          )}
          <div className="mt-5 grid gap-4 border-t border-white/[0.06] pt-4 sm:grid-cols-2">
            <Fact label="LEGAL ENTITY" value={profile.legalName} />
            <Fact label="ENTITY TYPE" value={profile.legalEntityType?.replaceAll("_", " ")} />
            <Fact label="JURISDICTION" value={profile.jurisdictionCountry} />
            <Fact label="LEGAL STATUS" value={profile.legalEntityStatus?.replaceAll("_", " ")} />
            <Fact label="UNIT TYPE" value={profile.unitType.replaceAll("_", " ")} />
            <Fact label="OPERATING STATUS" value={profile.operatingStatus.replaceAll("_", " ")} />
            <Fact label="CLOSED" value={profile.closedOn} />
            <Fact label="PARENT ORGANIZATION" value={profile.parentOrganization?.name} />
          </div>
          {profile.parentOrganization ? (
            <Link href={"/organizations/" + encodeURIComponent(profile.parentOrganization.slug ?? profile.parentOrganization.id)} className="mt-4 inline-flex items-center gap-1.5 text-[10px] text-zinc-400 hover:text-white">
              View parent organization <ArrowRight className="size-3" />
            </Link>
          ) : null}
          {profile.websiteUrl ? (
            <a href={profile.websiteUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-lg border border-white/[0.08] px-3 py-2 text-[10px] text-zinc-300 hover:bg-white/[0.04]">
              Official website <ExternalLink className="size-3" />
            </a>
          ) : null}
        </Panel>

        <Panel eyebrow="GEOGRAPHY" title="Public office locations" icon={<Globe2 className="size-4" />}>
          {profile.locations.length ? (
            <div className="space-y-3">
              {profile.locations.map((location, index) => (
                <div key={location.locationKind + "-" + index} className="border-b border-white/[0.05] pb-3 last:border-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-medium text-zinc-200">{location.cityName ?? "City not specified"}</span>
                    {location.isPrimary ? <span className="rounded bg-red-500/[0.08] px-1.5 py-0.5 text-[8px] text-red-200/70">Primary</span> : null}
                  </div>
                  <div className="mt-1 text-[10px] text-zinc-500">{[location.countryName, location.countryCode].filter(Boolean).join(" · ") || "Country not specified"}</div>
                  <div className="mt-1 text-[9px] text-zinc-600">{location.locationKind.replaceAll("_", " ")} · {location.coordinatePrecision} precision</div>
                  <div className="mt-2"><EvidenceSource source={location.source} /></div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState>No public office location has passed the map evidence and redistribution requirements.</EmptyState>
          )}
          <p className="mt-4 border-t border-white/[0.06] pt-3 text-[9px] leading-relaxed text-zinc-600">
            Only city-level public locations are shown. Street addresses and exact coordinates are not displayed on this profile.
          </p>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel eyebrow="CREDITS" title="Games developed or published" icon={<Gamepad2 className="size-4" />}>
          {profile.gameCredits.length ? (
            <div className="space-y-3">
              {profile.gameCredits.map((credit) => (
                <div key={credit.gameId + "-" + credit.role} className="flex flex-col gap-1.5 border-b border-white/[0.05] pb-3 last:border-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <Link href={"/games/" + encodeURIComponent(credit.gameSlug ?? credit.gameId)} className="block truncate text-[11px] font-medium text-zinc-200 hover:text-white">{credit.gameTitle}</Link>
                    <div className="mt-1 text-[9px] text-zinc-600">{credit.role.replaceAll("_", " ")}{credit.validFrom ? " · from " + credit.validFrom : ""}{credit.validUntil ? " · until " + credit.validUntil : ""}</div>
                  </div>
                  <EvidenceSource source={credit.source} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState>No game credit with allowed evidence is available.</EmptyState>
          )}
        </Panel>

        <Panel eyebrow="CORPORATE STRUCTURE" title="Source-backed relationships" icon={<Network className="size-4" />}>
          {profile.relationships.length ? (
            <div className="space-y-3">
              {profile.relationships.map((relationship, index) => (
                <div key={relationship.organizationId + "-" + relationship.relationshipType + "-" + index} className="border-b border-white/[0.05] pb-3 last:border-0 last:pb-0">
                  <div className="text-[11px] font-medium text-zinc-200">{relationship.organizationName}</div>
                  <div className="mt-1 text-[9px] text-zinc-500">{relationship.direction} · {relationship.relationshipType.replaceAll("_", " ")}</div>
                  <div className="mt-2"><EvidenceSource source={relationship.source} /></div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState>No corporate relationship with allowed source evidence is available.</EmptyState>
          )}
        </Panel>
      </div>
    </div>
  );
}

function gameLineageLabel(relation: GameProfile["lineage"][number]) {
  const label = relation.relationKind.replaceAll("_", " ");
  if (relation.relationKind === "same_universe") return "Same universe as";
  if (relation.relationKind === "crossover") return "Crossover with";
  if (relation.relationKind === "other") {
    return relation.direction === "incoming" ? "Related to" : "Related title";
  }
  return relation.direction === "incoming" ? "This game is a " + label + " of" : label;
}

export function GameProfileView({ profile }: { profile: GameProfile }) {
  return (
    <div className="space-y-5">
      <ProfileHeader
        eyebrow="GAME PROFILE"
        title={profile.title}
        subtitle={profile.gameType.replaceAll("_", " ") + " · " + (profile.identityVerifiedAt ? "canonical title verified" : "canonical title review not recorded")}
        backHref="/games"
        backLabel="Back to games library"
        status={profile.developmentStatus}
      />

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <div className="rounded-xl border border-white/[0.07] bg-[#101013] p-4">
          <div className="text-[8px] font-semibold tracking-[0.15em] text-zinc-600">FIRST ANNOUNCED</div>
          <div className="mt-2 text-[13px] font-semibold text-zinc-200">{profile.firstAnnouncedOn ?? "Not recorded"}</div>
          <div className="mt-1 text-[9px] text-zinc-600">{profile.announcementDatePrecision} precision</div>
        </div>
        <div className="rounded-xl border border-white/[0.07] bg-[#101013] p-4">
          <div className="text-[8px] font-semibold tracking-[0.15em] text-zinc-600">CREDITED ORGANIZATIONS</div>
          <div className="mt-2 text-[13px] font-semibold text-zinc-200">{profile.developersAndPublishers.length.toLocaleString("en-US")}</div>
          <div className="mt-1 text-[9px] text-zinc-600">Allowed source evidence</div>
        </div>
        <div className="rounded-xl border border-white/[0.07] bg-[#101013] p-4">
          <div className="text-[8px] font-semibold tracking-[0.15em] text-zinc-600">PLATFORMS / RELEASES</div>
          <div className="mt-2 text-[13px] font-semibold text-zinc-200">{new Set(profile.releases.map((release) => release.platformName)).size.toLocaleString("en-US")}</div>
          <div className="mt-1 text-[9px] text-zinc-600">{profile.releases.length} source-backed release records</div>
        </div>
        <div className="rounded-xl border border-white/[0.07] bg-[#101013] p-4">
          <div className="text-[8px] font-semibold tracking-[0.15em] text-zinc-600">GENRES / FRANCHISES</div>
          <div className="mt-2 text-[13px] font-semibold text-zinc-200">{profile.genres.length} / {profile.franchises.length}</div>
          <div className="mt-1 text-[9px] text-zinc-600">Source-backed classifications</div>
        </div>
      </section>

      <Panel eyebrow="OVERVIEW" title="About this game" icon={<Gamepad2 className="size-4" />}>
        {profile.description ? (
          <p className="whitespace-pre-line text-[11px] leading-[1.8] text-zinc-400">{profile.description}</p>
        ) : (
          <EmptyState>No approved, rights-cleared description is available for this game yet.</EmptyState>
        )}
        {profile.officialWebsiteUrl ? (
          <a href={profile.officialWebsiteUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-lg border border-white/[0.08] px-3 py-2 text-[10px] text-zinc-300 hover:bg-white/[0.04]">
            Official website <ExternalLink className="size-3" />
          </a>
        ) : null}
        {profile.aliases.length ? (
          <div className="mt-5 border-t border-white/[0.06] pt-4">
            <div className="mb-2 text-[9px] font-semibold tracking-[0.13em] text-zinc-600">SOURCE-BACKED ALIASES</div>
            <div className="flex flex-wrap gap-2">
              {profile.aliases.map((alias) => (
                <span key={alias.alias + "-" + alias.languageTag} className="rounded-md border border-white/[0.07] bg-white/[0.025] px-2 py-1 text-[9px] text-zinc-400">
                  {alias.alias}{alias.languageTag ? " · " + alias.languageTag : ""}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </Panel>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel eyebrow="CREDITS" title="Developers, publishers and partners" icon={<Building2 className="size-4" />}>
          {profile.developersAndPublishers.length ? (
            <div className="space-y-3">
              {profile.developersAndPublishers.map((credit) => (
                <div key={credit.organizationId + "-" + credit.role} className="flex items-center justify-between gap-3 border-b border-white/[0.05] pb-3 last:border-0 last:pb-0">
                  <div className="min-w-0">
                    <Link href={"/organizations/" + encodeURIComponent(credit.organizationSlug ?? credit.organizationId)} className="block truncate text-[11px] font-medium text-zinc-200 hover:text-white">{credit.organizationName}</Link>
                    <div className="mt-1 text-[9px] text-zinc-600">{credit.role.replaceAll("_", " ")}</div>
                  </div>
                  <EvidenceSource source={credit.source} />
                </div>
              ))}
            </div>
          ) : <EmptyState>No developer or publisher credit with allowed source evidence is available.</EmptyState>}
        </Panel>

        <Panel eyebrow="CLASSIFICATION" title="Genres and categories" icon={<ShieldCheck className="size-4" />}>
          {profile.genres.length ? (
            <div className="flex flex-wrap gap-2">
              {profile.genres.map((genre) => (
                <span key={genre.name} className="inline-flex flex-col gap-1 rounded-lg border border-white/[0.07] bg-white/[0.025] px-3 py-2">
                  <span className="text-[10px] text-zinc-300">{genre.name}</span>
                  <EvidenceSource source={genre.source} />
                </span>
              ))}
            </div>
          ) : <EmptyState>No genre has an allowed source record yet.</EmptyState>}
          {profile.franchises.length ? (
            <div className="mt-5 border-t border-white/[0.06] pt-4">
              <div className="mb-2 text-[9px] font-semibold tracking-[0.13em] text-zinc-600">FRANCHISE MEMBERSHIP</div>
              <div className="space-y-3">
                {profile.franchises.map((franchise) => (
                  <div key={franchise.franchiseId + "-" + franchise.relationKind}>
                    <Link href={"/franchises?q=" + encodeURIComponent(franchise.franchiseName)} className="text-[11px] font-medium text-zinc-200 hover:text-white">{franchise.franchiseName}</Link>
                    <div className="mt-1 text-[9px] text-zinc-600">{franchise.relationKind.replaceAll("_", " ")}{franchise.sequenceOrder ? " · #" + franchise.sequenceOrder : ""}</div>
                    <div className="mt-1"><EvidenceSource source={franchise.source} /></div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </Panel>
      </div>

      <Panel eyebrow="RELATIONSHIPS" title="Game lineage" icon={<Network className="size-4" />}>
        {profile.lineage.length ? (
          <div className="space-y-3">
            {profile.lineage.map((relation) => (
              <div key={relation.relationId} className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.05] pb-3 last:border-0 last:pb-0">
                <div className="min-w-0">
                  <div className="text-[9px] text-zinc-600">{gameLineageLabel(relation)}</div>
                  <Link
                    href={"/games/" + encodeURIComponent(relation.relatedGameSlug ?? relation.relatedGameId)}
                    className="mt-1 block truncate text-[11px] font-medium text-zinc-200 hover:text-white"
                  >
                    {relation.relatedGameTitle}
                  </Link>
                  <div className="mt-1 text-[8px] uppercase tracking-[0.1em] text-zinc-700">
                    {relation.direction === "outgoing" ? "Stored from this game" : "Stored from the linked game"}
                  </div>
                </div>
                <EvidenceSource source={relation.source} />
              </div>
            ))}
          </div>
        ) : (
          <EmptyState>No approved, rights-cleared game-to-game relationships are available.</EmptyState>
        )}
        <p className="mt-4 border-t border-white/[0.05] pt-3 text-[9px] leading-relaxed text-zinc-600">
          Relation labels describe the target game relative to the source game. Only approved relations with an enabled, reviewed source and allowed evidence rights appear here.
        </p>
      </Panel>

      <Panel eyebrow="DISTRIBUTION" title="Platform releases" icon={<CalendarDays className="size-4" />}>
        {profile.releases.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left">
              <thead>
                <tr className="border-b border-white/[0.07] text-[8px] font-semibold tracking-[0.12em] text-zinc-600">
                  <th className="px-3 py-2">PLATFORM</th>
                  <th className="px-3 py-2">REGION</th>
                  <th className="px-3 py-2">DATE</th>
                  <th className="px-3 py-2">STATUS / PRECISION</th>
                  <th className="px-3 py-2">SOURCE</th>
                </tr>
              </thead>
              <tbody>
                {profile.releases.map((release, index) => (
                  <tr key={release.platformName + "-" + index} className="border-b border-white/[0.04] last:border-0">
                    <td className="px-3 py-3 text-[10px] font-medium text-zinc-200">{release.platformName}</td>
                    <td className="px-3 py-3 text-[10px] text-zinc-500">{release.countryName ?? "Global / not specified"}</td>
                    <td className="px-3 py-3 text-[10px] text-zinc-500">{release.releaseDate ?? "Not announced"}</td>
                    <td className="px-3 py-3 text-[9px] text-zinc-500">{release.releaseStatus.replaceAll("_", " ")} · {release.datePrecision}</td>
                    <td className="px-3 py-3"><EvidenceSource source={release.source} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <EmptyState>No release record with allowed source evidence is available.</EmptyState>}
      </Panel>
    </div>
  );
}

export function ProfileUnavailable({ reason }: { reason: "database" | "not_found" }) {
  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-white/[0.08] bg-[#101013] px-6 py-10 text-center">
      <div className="mx-auto flex size-11 items-center justify-center rounded-xl border border-white/[0.07] bg-white/[0.025] text-zinc-500">
        <Building2 className="size-4" />
      </div>
      <h1 className="mt-4 text-[16px] font-semibold text-zinc-200">
        {reason === "database" ? "Profile database is not connected" : "Profile not found"}
      </h1>
      <p className="mx-auto mt-2 max-w-md text-[11px] leading-relaxed text-zinc-600">
        {reason === "database"
          ? "This profile needs the server-backed PostgreSQL database. The static site does not contain private or live database data."
          : "No organization or game matches this profile address. The record may not exist or may not have a canonical profile slug."}
      </p>
      <Link href="/developers" className="mt-5 inline-flex items-center gap-2 text-[10px] text-zinc-400 hover:text-white">
        Return to dashboard <ArrowRight className="size-3" />
      </Link>
    </div>
  );
}
