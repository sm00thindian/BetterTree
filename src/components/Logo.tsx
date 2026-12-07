export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id="bt-logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--accent-strong)" />
          <stop offset="1" stopColor="var(--teal)" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#bt-logo)" />
      <g stroke="white" strokeWidth="2" strokeLinecap="round" fill="none">
        <path d="M16 25v-8M16 17l-6-5M16 17l6-5M10 12V8M22 12V8" />
      </g>
      <g fill="white">
        <circle cx="16" cy="25" r="2.4" />
        <circle cx="10" cy="7.5" r="2.4" />
        <circle cx="22" cy="7.5" r="2.4" />
      </g>
    </svg>
  )
}
