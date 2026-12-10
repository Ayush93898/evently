export function BrandLogo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2" y="4" width="20" height="16" rx="3" stroke="#D2BBFF" strokeWidth="1.75" />
      <path d="M8 4V20" stroke="#7C3AED" strokeWidth="1.75" />
      <circle cx="15" cy="12" r="2.5" fill="#4CD7F6" />
    </svg>
  );
}
