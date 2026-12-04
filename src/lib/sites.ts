/**
 * Exact site points, taken from the client's Google Maps links (coordinates checked against each link).
 * Used by the footer map and by the map on each project page.
 */
export interface SitePin {
  lat: number;
  lng: number;
  /** The client's own Google Maps link for the site. */
  link: string;
}

/**
 * Corporate office (Squarefoot Realty, 2-78/B, Kongara Kalan), from the client's Google Maps link.
 * Only the office point is used: that link also carried the sharer's own starting point.
 */
export const officePin = { lat: 17.2142192, lng: 78.5461665 };

export const sitePins: Record<string, SitePin> = {
  "squarefoot-origin": { lat: 17.246768, lng: 78.590807, link: "https://maps.app.goo.gl/m1PAG8Pb8ELZBafp6" },
  "the-urban-ranch": { lat: 17.212122, lng: 78.551677, link: "https://maps.app.goo.gl/ekSUp67ANyjE3vSH7" },
  "the-square": { lat: 17.214721, lng: 78.548666, link: "https://maps.app.goo.gl/RpviW3FwaGpFM2vx7" },
  "challa-elite": { lat: 17.210424, lng: 78.473306, link: "https://maps.app.goo.gl/QimbrJW75XLZzyC68" },
  "trans-elite": { lat: 17.234102, lng: 78.561281, link: "https://maps.app.goo.gl/WFqNnT8fsFJ2R4558" },
  "trans-arcade": { lat: 17.234653, lng: 78.560603, link: "https://maps.app.goo.gl/5dHmMJH7cLHuy7zFA" },
};
