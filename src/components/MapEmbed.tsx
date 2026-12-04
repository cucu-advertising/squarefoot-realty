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
  return (
    <div>
      <div className="map">
        <iframe src={src} title={`Map: ${label}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
      </div>
      <p className="map__note">
        <span>{pin ? "Pinned on the site." : "Area map."}</span>
        <a href={link} target="_blank" rel="noopener noreferrer" className="tlink">
          Open in Google Maps
        </a>
      </p>
    </div>
  );
}
