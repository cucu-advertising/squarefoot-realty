/**
 * Google Map of the area, shown directly. The query is an area/locality from the brochures;
 * exact site pins should be supplied by the client.
 */
export default function MapEmbed({ query, label }: { query: string; label: string }) {
  const src = `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=13&output=embed`;
  const link = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  return (
    <div>
      <div className="map">
        <iframe src={src} title={`Map: ${label}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
      </div>
      <p className="map__note">
        <span>Area map; exact site pin to follow.</span>
        <a href={link} target="_blank" rel="noopener noreferrer" className="tlink">
          Open in Google Maps
        </a>
      </p>
    </div>
  );
}
