import { isDatabaseConfigured } from "@gia/database";
import {
  getIndustryOverviewMetrics,
  listDataSources,
  listPublishedNews,
  listPublishedReports,
  type DataSourceSummary,
  type IndustryOverviewMetrics,
  type PublishedNewsItem,
  type PublishedReportItem,
} from "@gia/database/operations";
import { OverviewDashboard } from "@/components/dashboard/overview-dashboard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let dataSources: DataSourceSummary[] = [];
  let recentNews: PublishedNewsItem[] = [];
  let recentReports: PublishedReportItem[] = [];
  let metrics: IndustryOverviewMetrics | undefined;
  if (isDatabaseConfigured()) {
    try {
      const [sources, overview, news, reports] = await Promise.all([
        listDataSources(),
        getIndustryOverviewMetrics(),
        listPublishedNews({ page: 1, pageSize: 5 }),
        listPublishedReports({ page: 1, pageSize: 3 }),
      ]);
      dataSources = sources;
      metrics = overview;
      recentNews = news.items;
      recentReports = reports.items;
    } catch {
      dataSources = [];
      recentNews = [];
      recentReports = [];
      metrics = undefined;
    }
  }
  return <OverviewDashboard dataSources={dataSources} metrics={metrics} recentNews={recentNews} recentReports={recentReports} />;
}
