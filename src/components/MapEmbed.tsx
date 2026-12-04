import { sitePins } from "@/lib/sites";

type Point = { lat: number; lng: number; link?: string };

/**
 * Google Map with "Get directions" and "Open in Google Maps". Pinned on an exact point: a project's
 * site (by slug, from src/lib/sites.ts) or a given `point` (the office). Without one it shows the area.
 */
export default function MapEmbed({ slug, point, query, label, note }: { slug?: string; point?: Point; query?: string; label: string; note?: string }) {
  const pin: Point | undefined = point ?? (slug ? sitePins[slug] : undefined);
  const q = pin ? `${pin.lat},${pin.lng}` : (query ?? label);
  const src = `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=${pin ? 15 : 13}&output=embed`;
  const link = pin?.link ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  // Directions to the site from wherever the visitor is (opens the Google Maps app on phones).
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`;
  return (
    <div>
      <div className="map">
        <iframe src={src} title={`Map: ${label}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
      </div>
      <div className="map__actions">
        <a href={directions} target="_blank" rel="noopener noreferrer" className="pill">
          Get directions
        </a>
        <a href={link} target="_blank" rel="noopener noreferrer" className="pill pill--ghost">
          Open in Google Maps
        </a>
      </div>
      <p className="map__note">{note ?? (pin ? "Pinned on the site." : "Area map.")}</p>
    </div>
  );
}
