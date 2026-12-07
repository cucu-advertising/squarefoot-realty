import type { MetadataRoute } from "next";
import { site } from "@/lib/site";
import { pageProjects } from "@/lib/projects";

// Generated once at build time (also required for the static Hostinger build).
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const pages = ["", "/about", "/projects", "/contact", "/brochures", "/privacy"].map((p) => ({
    url: `${site.url}${p}`,
    lastModified: now,
    changeFrequency: "monthly" as const,
    priority: p === "" ? 1 : 0.7,
  }));
  const projects = pageProjects.map((p) => ({
    url: `${site.url}/projects/${p.slug}`,
    lastModified: now,
    changeFrequency: "monthly" as const,
    priority: p.status === "completed" ? 0.5 : 0.9,
  }));
  return [...pages, ...projects];
}
