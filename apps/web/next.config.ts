import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDirectory = path.dirname(fileURLToPath(import.meta.url));
const mapStyleUrl = process.env.NEXT_PUBLIC_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/dark";
const mapStyleOrigin = new URL(mapStyleUrl).origin;
const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "frame-src 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https:",
  `connect-src 'self' ipc: http://ipc.localhost ${mapStyleOrigin} https://*.openfreemap.org`,
  "worker-src 'self' blob:",
].join("; ");

const productionSecurityHeaders = process.env.NODE_ENV === "production"
  ? [{ key: "Content-Security-Policy", value: contentSecurityPolicy }]
  : [];

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: path.resolve(appDirectory, "../../"),
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: ["@gia/database"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          ...productionSecurityHeaders,
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
