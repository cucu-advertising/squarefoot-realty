import Reel, { type ReelCard } from "./Reel";
import { getProject } from "@/lib/projects";

/** Completed work as information cards in the horizontal reel (home page and projects page). */
export default function DeliveredReel({ id, intro }: { id?: string; intro: React.ReactNode }) {
  const cards: ReelCard[] = [
    { project: getProject("challa-elite")!, size: "x", caption: "Residential Apartments · Tukkuguda", info: ["2 & 3 BHK", "1,150 – 1,895 sft"], lines: ["TS RERA No. P02400003013", "Completed  ·  OC received"] },
    { project: getProject("trans-elite")!, size: "x", caption: "Residential Apartments · Adibatla", info: ["2 & 3 BHK", "1,245 – 1,830 sft"], lines: [ "Completed  ·  OC received"] },
    { project: getProject("trans-arcade")!, size: "x", caption: "Commercial Spaces · Adibatla", info: ["60,000 sft leased of spaces"] , lines: [ "Completed  ·  OC received"] },
    { project: getProject("lokeshwari-residency")!, size: "x", caption: "Residential Apartments · Habsiguda, Hyderabad", info: ["Residential"] , lines: [ "Completed  ·  OC received"] },
  ];
  return <Reel id={id} intro={intro} cards={cards} />;
}
