import type { NextConfig } from "next";

import { craftRedirects } from "./scripts/craft-redirects.mjs";

// Set by `npm run build:cloudflare`. A static export has no server, so redirects
// are written to `out/_redirects` instead (scripts/cloudflare-export.mjs).
const isStaticExport = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = isStaticExport
  ? { output: "export", images: { unoptimized: true } }
  : {
      async redirects() {
        // `:rest*` also matches nothing, so this covers the page and its
        // opengraph-image / twitter-image routes.
        return craftRedirects().map(({ from, to }) => ({
          source: `${from}/:rest*`,
          destination: `${to}/:rest*`,
          permanent: true,
        }));
      },
    };

export default nextConfig;
