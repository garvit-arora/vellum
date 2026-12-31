import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["@future-agi/omega-core", "@future-agi/omega-memory"],
};

export default nextConfig;
