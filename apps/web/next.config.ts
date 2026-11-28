import type { NextConfig } from "next";

const apiInternal = process.env.API_INTERNAL_URL ?? "http://localhost:4000";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: new URL("../..", import.meta.url).pathname,
  transpilePackages: ["@halfbuilt/shared"],
  images: {
    remotePatterns: [{ protocol: "https", hostname: "avatars.githubusercontent.com" }],
  },
  // Dev parity with prod (Caddy routes /api and /auth to Express before Next sees them).
  async rewrites() {
    return [
      { source: "/pitch", destination: "/pitch/index.html" },
      { source: "/api/:path*", destination: `${apiInternal}/api/:path*` },
      { source: "/auth/:path*", destination: `${apiInternal}/auth/:path*` },
    ];
  },
};

export default nextConfig;
