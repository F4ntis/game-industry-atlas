import { isDatabaseConfigured } from "@gia/database";
import {
  getIndustryOverviewMetrics,
  listDataSources,
  type DataSourceSummary,
  type IndustryOverviewMetrics,
} from "@gia/database/operations";
import { OverviewDashboard } from "@/components/dashboard/overview-dashboard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let dataSources: DataSourceSummary[] = [];
  let metrics: IndustryOverviewMetrics | undefined;
  if (isDatabaseConfigured()) {
    try {
      [dataSources, metrics] = await Promise.all([
        listDataSources(),
        getIndustryOverviewMetrics(),
      ]);
    } catch {
      dataSources = [];
      metrics = undefined;
    }
  }
  return <OverviewDashboard dataSources={dataSources} metrics={metrics} />;
}
