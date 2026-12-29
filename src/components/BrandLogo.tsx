export const DEFAULT_GROUP_LOGO = '/assets/aistudio/____________d3b2ce8b.PNG';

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
  const resolvedSrc = src || DEFAULT_GROUP_LOGO;
  const isUploadedDefault = resolvedSrc === DEFAULT_GROUP_LOGO;
  return (
    <img
      src={resolvedSrc}
      alt={alt}
      className={`${isUploadedDefault ? 'object-cover object-bottom' : 'object-contain'} shrink-0 ${className}`}
    />
  );
}
