import { isDatabaseConfigured } from "@gia/database";
import { listDataSources, type DataSourceSummary } from "@gia/database/operations";
import { OverviewDashboard } from "@/components/dashboard/overview-dashboard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let dataSources: DataSourceSummary[] = [];
  if (isDatabaseConfigured()) {
    try {
      dataSources = await listDataSources();
    } catch {
      dataSources = [];
    }
  }
  return <OverviewDashboard dataSources={dataSources} />;
}
