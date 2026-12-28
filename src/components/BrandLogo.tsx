export const DEFAULT_GROUP_LOGO = '/src/assets/images/scout_emblem_modariya_1798449701466.jpg';

interface BrandLogoProps {
  src?: string | null;
  alt?: string;
  className?: string;
}

export function BrandLogo({
  src,
  alt = 'شعار الفوج الأول – المضرية',
  className = 'w-10 h-10',
}: BrandLogoProps) {
  return (
    <img
      src={src || DEFAULT_GROUP_LOGO}
      alt={alt}
      className={`rounded-full object-contain bg-white border border-[#E2DFD7] shrink-0 ${className}`}
    />
  );
}
