import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nookAssetCacheControl =
  process.env.NODE_ENV === "development"
    ? "no-cache, must-revalidate"
    : "public, max-age=86400, must-revalidate";

const nextConfig: NextConfig = {
  agentRules: false,
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        source: "/rive/:file*.wasm",
        headers: [
          { key: "Content-Type", value: "application/wasm" },
          { key: "Cache-Control", value: "public, max-age=86400, must-revalidate" },
        ],
      },
      {
        source: "/nook/cats/:path*",
        headers: [{ key: "Cache-Control", value: nookAssetCacheControl }],
      },
      {
        source: "/nook/rig/:path*",
        headers: [{ key: "Cache-Control", value: nookAssetCacheControl }],
      },
    ];
  },
};

export default nextConfig;
