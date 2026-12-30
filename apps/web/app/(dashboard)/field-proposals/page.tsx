import { OfficialFieldProposals } from "@/components/dashboard/official-field-proposals";

type PageProps = {
  searchParams: Promise<{ candidateId?: string | string[] }>;
};

export default async function OfficialFieldProposalsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const candidateId = Array.isArray(params.candidateId)
    ? params.candidateId[0] ?? ""
    : params.candidateId ?? "";
  return <OfficialFieldProposals initialCandidateId={candidateId} />;
}
