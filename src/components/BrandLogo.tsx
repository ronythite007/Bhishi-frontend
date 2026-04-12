import { cn } from "@/lib/utils";

interface BrandLogoProps {
  className?: string;
  alt?: string;
}

export default function BrandLogo({ className, alt = "Chitti Bhishi logo" }: BrandLogoProps) {
  return (
    <img
      src="/logo.png"
      alt={alt}
      className={cn("object-contain select-none", className)}
      draggable={false}
      decoding="async"
      loading="eager"
    />
  );
}
