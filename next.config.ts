import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

/**
 * STATIC_EXPORT=1 builds plain files for ordinary web hosting (Hostinger public_html): no Node
 * server, so no API routes, no image optimisation and no server headers (.htaccess sets those).
 * See scripts/build-hostinger.mjs.
 */
const staticExport = process.env.STATIC_EXPORT === "1";

const staticConfig: NextConfig = {
  poweredByHeader: false,
  output: "export",
  distDir: ".next-static",
  trailingSlash: true,
  // Pre-sized copies made by scripts/build-hostinger.mjs (see src/lib/static-image-loader.ts).
  images: { loader: "custom", loaderFile: "./src/lib/static-image-loader.ts", deviceSizes: [828, 1600, 2560, 3840], imageSizes: [640], qualities: [70, 80] },
  // Own type-check scope, so leftovers of a normal build/dev run in .next are not checked.
  typescript: { tsconfigPath: "tsconfig.static.json" },
};

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [390, 640, 828, 1080, 1280, 1600, 1920, 2560, 3840],
    qualities: [70, 80],
  },
  // Gated brochures live outside /public and must ship with the server bundle.
  outputFileTracingIncludes: {
    "/api/brochure/[slug]": ["./private/brochures/*.pdf"],
    "/api/enquiry": ["./private/brochures/*.pdf"],
    "/api/brochure-status": ["./private/brochures/*.pdf"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default staticExport ? staticConfig : nextConfig;
