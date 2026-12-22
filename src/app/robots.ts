import type { MetadataRoute } from "next";
import { site } from "@/lib/site";

// Generated once at build time (also required for the static Hostinger build).
export const dynamic = "force-static";

// The rules from the client's SEO sheet. Its Sitemap line gave the home page address; it points
// at the sitemap file itself here, since a sitemap line has to name the XML file.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", disallow: ["", "/cgi-bin/"] }],
    sitemap: `${site.url}/sitemap.xml`,
  };
}
