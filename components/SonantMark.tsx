/** The Sonant mark: an orange tile with a black diamond, as in the app icon. */
export default function SonantMark({ size = 20, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      className={`block shrink-0 ${className}`.trim()}
    >
      <rect width="48" height="48" rx="11" fill="#E85D2F" />
      <path d="M24 13.5 34.5 24 24 34.5 13.5 24z" fill="#0A0A0A" />
    </svg>
  );
}
