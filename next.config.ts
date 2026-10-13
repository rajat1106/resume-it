import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native / Node-only packages used by API routes.
  serverExternalPackages: ["better-sqlite3", "mammoth", "unpdf", "puppeteer-core", "docx"],
  experimental: {
    // The on-disk dev cache kept serving stale CSS after edits; this app is small enough without it.
    turbopackFileSystemCacheForDev: false,
  },
};

export default nextConfig;
