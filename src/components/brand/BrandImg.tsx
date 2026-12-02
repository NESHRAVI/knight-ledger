import Image from "next/image";

export type BrandAsset = "knight" | "duck" | "search" | "knights-script" | "swords";

const SRC: Record<BrandAsset, string> = {
  knight: "/brand/knight.png",
  duck: "/brand/duck.png",
  search: "/brand/search.png",
  "knights-script": "/brand/knights-script.png",
  swords: "/brand/swords.png",
};

/** Raster brand marks from /public/brand. Dark glyphs (search/swords) tint gold via CSS. */
export function BrandImg({
  name,
  size = 24,
  className = "",
  alt,
  priority,
}: {
  name: BrandAsset;
  size?: number;
  className?: string;
  alt?: string;
  priority?: boolean;
}) {
  /* Swords PNG is pre-tinted gold — skip brand-search-gold so blade detail stays. */
  const gold = name === "search";
  return (
    <Image
      src={SRC[name]}
      alt={alt ?? ""}
      width={size}
      height={size}
      priority={priority}
      quality={95}
      className={`object-contain ${gold ? "brand-search-gold" : ""} ${className}`}
      aria-hidden={alt ? undefined : true}
    />
  );
}
