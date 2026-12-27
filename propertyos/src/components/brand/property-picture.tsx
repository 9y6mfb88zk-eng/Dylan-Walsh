import type { Property } from "@/lib/types";
import { PropertyArt } from "./property-art";

/** The landlord's own photo when there is one, otherwise a drawing of that kind of home. */
export function PropertyPicture({ property: p, className }: { property: Pick<Property, "id" | "type" | "photos" | "address">; className?: string }) {
  const [cover] = p.photos;
  return cover ? (
    // eslint-disable-next-line @next/next/no-img-element -- private files are served by our own route
    <img src={cover.url} alt={`Photo of ${p.address}`} loading="lazy" className={`${className ?? ""} object-cover`} />
  ) : (
    <PropertyArt type={p.type} seed={p.id} className={className} />
  );
}
