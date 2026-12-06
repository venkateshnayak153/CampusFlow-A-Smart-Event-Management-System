import { useTheme } from '@mui/material'

/** Original abstract illustration: a calendar, a ticket and a check mark. */
export default function HeroIllustration() {
  const { palette: p } = useTheme()
  return (
    <svg viewBox="0 0 440 340" width="100%" role="img" aria-label="A calendar of events with an entry ticket">
      <rect x="40" y="30" width="300" height="250" rx="18" fill={p.background.paper} stroke={p.divider} strokeWidth="2" />
      <path d="M40 48a18 18 0 0 1 18-18h264a18 18 0 0 1 18 18v34H40z" fill={p.primary.main} />
      {[110, 270].map((x) => <rect key={x} x={x} y="14" width="12" height="36" rx="6" fill={p.secondary.main} />)}
      {Array.from({ length: 15 }, (_, i) => (
        <rect key={i} x={68 + (i % 5) * 52} y={108 + Math.floor(i / 5) * 52} width="36" height="36" rx="8"
          fill={i === 7 ? p.secondary.main : p.divider} opacity={i === 7 ? 1 : 0.7} />
      ))}
      <g transform="translate(220 220) rotate(-8)">
        <rect width="190" height="92" rx="12" fill={p.background.paper} stroke={p.primary.main} strokeWidth="3" />
        <line x1="128" y1="8" x2="128" y2="84" stroke={p.primary.main} strokeWidth="2" strokeDasharray="6 6" />
        <rect x="18" y="22" width="86" height="12" rx="6" fill={p.primary.main} />
        <rect x="18" y="46" width="64" height="9" rx="4" fill={p.divider} />
        <path d="M145 46l11 11 21-23" fill="none" stroke={p.primary.main} strokeWidth="6" strokeLinecap="round" />
      </g>
    </svg>
  )
}
