import { site } from "@/lib/site";

/**
 * Canonical addresses exactly as listed in the client's SEO sheet. Some end in "/" and some do
 * not; they are written out one by one because the Hostinger build would otherwise add "/" to all
 * of them (Next.js does that for metadata `alternates.canonical` when `trailingSlash` is on).
 */
const canonicalPaths: Record<string, string> = {
  "/": "/",
  "/about": "/about",
  "/projects": "/projects",
  "/contact": "/contact",
  "/projects/squarefoot-origin": "/projects/squarefoot-origin/",
  "/projects/the-urban-ranch": "/projects/the-urban-ranch/",
  "/projects/the-square": "/projects/the-square/",
  "/projects/challa-elite": "/projects/challa-elite/",
  "/projects/trans-elite": "/projects/trans-elite/",
  "/projects/trans-arcade": "/projects/trans-arcade",
};

/** `<link rel="canonical">` for a page; React places it in the page's <head>. */
export default function Canonical({ path }: { path: string }) {
  return <link rel="canonical" href={`${site.url}${canonicalPaths[path] ?? path}`} />;
}
