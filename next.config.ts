import type { NextConfig } from "next";

const SALES_OPS_DATA_CACHE = 'public, max-age=600, s-maxage=86400, stale-while-revalidate=604800';
const SALES_OPS_PDF_CACHE = 'public, max-age=3600, s-maxage=604800, stale-while-revalidate=2592000, immutable';

const nextConfig: NextConfig = {
  turbopack: {},
  webpack: (config) => {
    config.resolve.fallback = { fs: false, path: false, crypto: false };
    return config;
  },
  async redirects() {
    return [
      // Field Desk was renamed Plot (2026-12-11). Old links keep working.
      { source: '/field', destination: '/rsu', permanent: true },
      { source: '/homes', destination: '/wh', permanent: true },
      { source: '/hustle', destination: '/', permanent: true },
      // Plot moved off the Sales Ops site to its own page (2026-12-30), like /pullthrough.
      { source: '/sales-ops/field', destination: '/plot', permanent: true },
      { source: '/sales-ops/field/:path*', destination: '/plot/:path*', permanent: true },
      { source: '/sales-ops/plot', destination: '/plot', permanent: true },
      { source: '/sales-ops/plot/:path*', destination: '/plot/:path*', permanent: true },
      // Pages that only had mock data are off for now (2026-12-30).
      { source: '/sales-ops/reporting/epc-installs', destination: '/sales-ops/reporting/bookings', permanent: false },
      { source: '/sales-ops/reporting/epc-installs/:path*', destination: '/sales-ops/reporting/bookings', permanent: false },
      { source: '/sales-ops/reporting/leads/:sourceId', destination: '/sales-ops/reporting/leads', permanent: false },
      // Lead Tracker lives under Reporting (2026-12-14).
      { source: '/sales-ops/leads', destination: '/sales-ops/reporting/leads', permanent: true },
      { source: '/sales-ops/leads/:path*', destination: '/sales-ops/reporting/leads/:path*', permanent: true },
      // The HQ task board was merged into The Grid (2026-12-15).
      { source: '/grid/tasks', destination: '/grid', permanent: true },
      { source: '/grid/tasks/:path*', destination: '/grid', permanent: true },
    ];
  },
  async headers() {
    return [
      {
        // JSON + TopoJSON assets powering the map. Dated content, so the edge
        // can hold them for a day and keep serving stale while revalidating.
        source: '/sales-ops/data/:path*.json',
        headers: [{ key: 'cache-control', value: SALES_OPS_DATA_CACHE }],
      },
      {
        // Merdeka PDFs — swap the file + bump the filename when Colten posts
        // a new cycle, so immutable is safe here.
        source: '/sales-ops/data/pdfs/:path*.pdf',
        headers: [{ key: 'cache-control', value: SALES_OPS_PDF_CACHE }],
      },
    ];
  },
};

export default nextConfig;
