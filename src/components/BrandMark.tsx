interface BrandMarkProps {
  /** Pixel size (width and height). */
  size?: number;
  className?: string;
}

/** App mark — red tray with cream/green/peach L compartments (`public/bento.svg`). */
export function BrandMark({ size = 22, className }: BrandMarkProps) {
  return (
    <img
      className={className ? `brand-mark ${className}` : 'brand-mark'}
      src="/bento.svg"
      alt=""
      width={size}
      height={size}
      decoding="async"
    />
  );
}
