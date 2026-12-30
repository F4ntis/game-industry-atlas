import { createHash } from "node:crypto";
import type { SourceImportCandidate } from "@gia/database/imports";
import type { WikidataOrganizationBinding } from "./query.ts";

const DEVELOPER_CLASS = "Q210167";
const PUBLISHER_CLASS = "Q1137109";

type Accumulator = {
  qid: string;
  label: string;
  roles: Set<"developer" | "publisher">;
  classes: Set<string>;
  countryCodes: Set<string>;
  countryNames: Set<string>;
  inceptionDates: Set<string>;
};

function qidFromUri(value?: string): string | null {
  const match = value?.match(/\/entity\/(Q[1-9][0-9]*)$/);
  return match?.[1] ?? null;
}

function safeDate(value?: string): string | null {
  if (!value) return null;
  const normalized = value.replace(/^\+/, "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) return null;
  const parsed = new Date(normalized + "T00:00:00.000Z");
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== normalized
    ? null
    : normalized;
}

export function normalizeWikidataOrganizations(
  bindings: readonly WikidataOrganizationBinding[],
): SourceImportCandidate[] {
  const grouped = new Map<string, Accumulator>();

  for (const binding of bindings) {
    const qid = qidFromUri(binding.item?.value);
    const kind = qidFromUri(binding.kind?.value);
    const label = binding.itemLabel?.value?.trim();

    if (!qid || !label || label.length > 300) continue;
    if (kind !== DEVELOPER_CLASS && kind !== PUBLISHER_CLASS) continue;

    const role = kind === DEVELOPER_CLASS ? "developer" : "publisher";
    let candidate = grouped.get(qid);
    if (!candidate) {
      candidate = {
        qid,
        label,
        roles: new Set(),
        classes: new Set(),
        countryCodes: new Set(),
        countryNames: new Set(),
        inceptionDates: new Set(),
      };
      grouped.set(qid, candidate);
    }

    candidate.roles.add(role);
    candidate.classes.add(kind);

    const countryIso2 = binding.countryCode?.value?.trim().toUpperCase();
    if (countryIso2 && /^[A-Z]{2}$/.test(countryIso2)) candidate.countryCodes.add(countryIso2);

    const countryName = binding.countryLabel?.value?.trim();
    if (countryName && countryName.length <= 150) candidate.countryNames.add(countryName);

    const inceptionDate = safeDate(binding.inception?.value);
    if (inceptionDate) candidate.inceptionDates.add(inceptionDate);
  }

  return [...grouped.values()]
    .sort((left, right) => left.qid.localeCompare(right.qid, "en"))
    .map((candidate) => {
      const candidateRoles = [...candidate.roles].sort();
      const candidateData = {
        countryIso2: [...candidate.countryCodes].sort()[0] ?? null,
        countryName: [...candidate.countryNames].sort()[0] ?? null,
        inceptionDate: [...candidate.inceptionDates].sort()[0] ?? null,
        wikidataClasses: [...candidate.classes].sort(),
        alternateCountryCodes: [...candidate.countryCodes].sort().slice(1),
        alternateCountryNames: [...candidate.countryNames].sort().slice(1),
      };
      const hashInput = JSON.stringify({
        canonicalName: candidate.label,
        candidateRoles,
        candidateData,
      });

      return {
        sourceExternalId: candidate.qid,
        sourceUrl: "https://www.wikidata.org/entity/" + candidate.qid,
        canonicalName: candidate.label,
        candidateRoles,
        candidateData,
        candidateSha256: createHash("sha256").update(hashInput).digest("hex"),
      };
    });
}
