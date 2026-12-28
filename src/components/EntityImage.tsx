import { useState } from 'react';
import { Compass, User } from 'lucide-react';

interface EntityImageProps {
  src: string | null | undefined;
  alt: string;
  fallbackLabel?: string;
  kind?: 'MEMBER' | 'TROOP' | 'PATROL' | 'ACTIVITY';
  className?: string;
  onZoom?: () => void;
}

export function EntityImage({
  src,
  alt,
  fallbackLabel,
  kind = 'MEMBER',
  className = 'w-12 h-12 rounded-xl',
  onZoom,
}: EntityImageProps) {
  const [errored, setErrored] = useState(false);

  const hasValidSrc = !!src && !errored;
  const initials = fallbackLabel
    ? fallbackLabel
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])
        .join('')
    : '';

  const content = hasValidSrc ? (
    <img
      src={src!}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setErrored(true)}
      className={`object-cover w-full h-full ${onZoom ? 'transition-transform duration-200 group-hover:scale-105' : ''}`}
    />
  ) : (
    <div className="w-full h-full flex items-center justify-center bg-[#E8EFEA] text-[#143D2B] font-bold select-none">
      {kind === 'MEMBER' ? (
        initials ? <span className="text-sm">{initials}</span> : <User className="w-5 h-5 opacity-70" />
      ) : (
        <Compass className="w-6 h-6 opacity-75" />
      )}
    </div>
  );

  if (onZoom && hasValidSrc) {
    return (
      <button
        type="button"
        onClick={onZoom}
        className={`group relative overflow-hidden shrink-0 cursor-zoom-in focus-visible:ring-2 focus-visible:ring-[#143D2B] ${className}`}
        title="اضغط لتكبير الصورة"
        aria-label={`تكبير صورة ${alt}`}
      >
        {content}
      </button>
    );
  }

  return <div className={`relative overflow-hidden shrink-0 ${className}`}>{content}</div>;
}
