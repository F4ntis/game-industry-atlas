import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SectionPage } from "@/components/dashboard/section-page";
import { sectionConfigs } from "@/lib/sections";

type SectionPageProps = {
  params: Promise<{ section: string }>;
};

export function generateStaticParams() {
  return Object.keys(sectionConfigs).map((section) => ({ section }));
}

export async function generateMetadata({ params }: SectionPageProps): Promise<Metadata> {
  const { section } = await params;
  const config = sectionConfigs[section];
  if (!config) return { title: "Not found" };
  return { title: config.title };
}

export default async function SectionRoute({ params }: SectionPageProps) {
  const { section } = await params;
  const config = sectionConfigs[section];
  if (!config) notFound();
  return <SectionPage config={config} />;
}
