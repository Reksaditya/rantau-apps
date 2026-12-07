import Image from "next/image";
import rintisLogo from "../../../public/brand/rintis-logo.png";

interface BrandLogoProps {
  className?: string;
  preload?: boolean;
  sizes?: string;
}

export function BrandLogo({
  className = "w-44",
  preload = false,
  sizes = "(max-width: 639px) 144px, 208px",
}: BrandLogoProps) {
  return (
    <Image
      src={rintisLogo}
      alt="Rintis — Temukan arah, bangun usahamu."
      preload={preload}
      sizes={sizes}
      className={`block h-auto shrink-0 ${className}`}
    />
  );
}
