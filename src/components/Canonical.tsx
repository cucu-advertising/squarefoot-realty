import { site } from "@/lib/site";

/**
 * `<link rel="canonical">` for a page; React places it in the page's <head>. Every address ends in
 * "/", matching how the site is served on Hostinger and the client's sitemap.xml
 * (e.g. https://sftrealty.in/about/). Written out here rather than through metadata
 * `alternates.canonical` so the address is the same in every build.
 */
export default function Canonical({ path }: { path: string }) {
  return <link rel="canonical" href={`${site.url}${path.endsWith("/") ? path : `${path}/`}`} />;
}
