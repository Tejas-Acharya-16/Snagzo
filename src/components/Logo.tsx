/** Placeholder mark: a stitched Z. Replace public/brand/* and this file with the final logo. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <rect width="48" height="48" rx="11" fill="#0D100E" />
      <path d="M13 14 H35 L13 34 H35" fill="none" stroke="#C8F135" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 7.5" />
      <path d="M13 14 H35 L13 34 H35" fill="none" stroke="#C8F135" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" opacity=".55" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="logo">
      <LogoMark />
      <span className="logo-word">snagzo</span>
    </span>
  );
}
