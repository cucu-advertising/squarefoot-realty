import { sitePins } from "@/lib/sites";

/**
 * Google Map for a project page. Where the client has given the site's own Google Maps link
 * (src/lib/sites.ts), the map is pinned on the exact site; otherwise it shows the area.
 */
export default function MapEmbed({ slug, query, label }: { slug?: string; query: string; label: string }) {
  const pin = slug ? sitePins[slug] : undefined;
  const q = pin ? `${pin.lat},${pin.lng}` : query;
  const src = `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=${pin ? 15 : 13}&output=embed`;
  const link = pin ? pin.link : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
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
      <p className="map__note">{pin ? "Pinned on the site." : "Area map."}</p>
    </div>
  );
}
