import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CalendarDays,
  ChartCandlestick,
  ClipboardCheck,
  Database,
  FileBarChart,
  FileCheck2,
  Gamepad2,
  Globe2,
  Layers3,
  ListChecks,
  Map,
  MapPin,
  Newspaper,
  Network,
  ShoppingBag,
  ShieldCheck,
  Trophy,
  type LucideIcon,
} from "lucide-react";

export type NavigationItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  description: string;
};

export type NavigationGroup = {
  label: string;
  items: NavigationItem[];
};

export const navigationGroups: NavigationGroup[] = [
  {
    label: "DISCOVER",
    items: [
      { label: "Overview", href: "/", icon: BarChart3, description: "Global industry dashboard" },
      { label: "Explore map", href: "/explore", icon: Map, description: "Companies and studios around the world" },
      { label: "Developers", href: "/developers", icon: Gamepad2, description: "Game development studios and teams" },
      { label: "Publishers", href: "/publishers", icon: Building2, description: "Publishers and publishing labels" },
      { label: "Countries", href: "/countries", icon: Globe2, description: "Country and regional explorer" },
      { label: "Cities", href: "/cities", icon: MapPin, description: "Game industry cities and offices" },
    ],
  },
  {
    label: "GAME DATABASE",
    items: [
      { label: "Games library", href: "/games", icon: BookOpen, description: "Searchable game encyclopedia" },
      { label: "Release calendar", href: "/releases", icon: CalendarDays, description: "Upcoming and historical releases" },
      { label: "Game updates", href: "/updates", icon: Activity, description: "Patches, hotfixes and announcements" },
      { label: "Awards", href: "/awards", icon: Trophy, description: "Awards, nominations and winners" },
      { label: "Franchises", href: "/franchises", icon: Layers3, description: "Series and connected universes" },
    ],
  },
  {
    label: "INDUSTRY INTELLIGENCE",
    items: [
      { label: "Financial insights", href: "/financials", icon: BarChart3, description: "Sales, revenue and company financials" },
      { label: "Public companies", href: "/markets", icon: ChartCandlestick, description: "Listed companies, tickers and filings" },
      { label: "Stores & distribution", href: "/stores", icon: ShoppingBag, description: "Storefronts, fees and distribution" },
      { label: "Newsroom", href: "/newsroom", icon: Newspaper, description: "Verified gaming industry news" },
      { label: "Monthly reports", href: "/reports", icon: FileBarChart, description: "Monthly industry research and analysis" },
    ],
  },
  {
    label: "SYSTEM",
    items: [
      { label: "Data sources", href: "/data-sources", icon: Database, description: "Connectors, provenance and freshness" },
      { label: "Source governance", href: "/source-governance", icon: ShieldCheck, description: "Register sources and review rights before connector activation" },
      { label: "Account access", href: "/access-control", icon: ShieldCheck, description: "Manage GitHub accounts and application roles" },
      { label: "Official page review", href: "/official-page-review", icon: FileCheck2, description: "Review metadata snapshots from registered official websites" },
      { label: "Field proposals", href: "/field-proposals", icon: FileCheck2, description: "Review and apply verified official-page field updates" },
      { label: "Data activity", href: "/data-activity", icon: Activity, description: "Imports, validation and review queue" },
      { label: "Review inbox", href: "/review-inbox", icon: ClipboardCheck, description: "Verify organization candidates before publication" },
      { label: "External entity review", href: "/external-entity-review", icon: ListChecks, description: "Moderate IGDB game and company research candidates" },
      { label: "Canonical publication", href: "/canonical-publication", icon: ClipboardCheck, description: "Create new games and studios from individually verified fields" },
      { label: "Game lineage review", href: "/lineage-review", icon: Network, description: "Curate evidence-backed sequel, remake and related-game connections" },
      { label: "Newsroom review", href: "/newsroom-review", icon: Newspaper, description: "Approve source-backed newsroom drafts and withdrawals" },
      { label: "Recognition", href: "/recognition", icon: Award, description: "Industry awards and recognitions" },
    ],
  },
];

export const allNavigationItems = navigationGroups.flatMap((group) => group.items);
