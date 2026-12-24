/**
 * New Year confetti for the dark bands, drawn from the label language: dashed stitch streamers,
 * little hang tags and buttons. Decorative only, no gradients or glow, still under reduced motion.
 */
export function Confetti({ className = "" }: { className?: string }) {
  return (
    <svg className={`confetti ${className}`} viewBox="0 0 400 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <g fill="none" strokeLinecap="round" strokeWidth="3">
        <path className="cf-lime" strokeDasharray="10 8" d="M-10 40C40 10 70 70 120 40s80-30 110 0" />
        <path className="cf-paper" strokeDasharray="6 9" d="M250 -6c10 40 60 40 70 70s40 40 90 30" />
        <path className="cf-stone" strokeDasharray="12 7" d="M300 200c20-30 60-20 80-50" />
        <path className="cf-lime" strokeDasharray="8 8" d="M20 210c30-40 70-10 100-40" />
      </g>
      <g className="cf-bits">
        <rect className="cf-fill-lime" x="150" y="22" width="12" height="6" rx="2" transform="rotate(-25 156 25)" />
        <rect className="cf-fill-paper" x="210" y="70" width="10" height="5" rx="2" transform="rotate(35 215 72)" />
        <rect className="cf-fill-stone" x="60" y="110" width="12" height="6" rx="2" transform="rotate(15 66 113)" />
        <rect className="cf-fill-lime" x="345" y="120" width="12" height="6" rx="2" transform="rotate(-40 351 123)" />
        <rect className="cf-fill-paper" x="110" y="160" width="9" height="5" rx="2" transform="rotate(60 114 162)" />
        <circle className="cf-fill-lime" cx="270" cy="150" r="4" />
        <circle className="cf-fill-paper" cx="40" cy="70" r="3" />
        <circle className="cf-fill-stone" cx="380" cy="40" r="3.5" />
        <circle className="cf-fill-lime" cx="190" cy="190" r="3" />
        {/* a tiny hang tag */}
        <g transform="rotate(18 330 70)">
          <path className="cf-fill-lime" d="M322 60h16l6 8v14h-28V68z" />
          <circle cx="330" cy="68" r="2.2" fill="#0d100e" />
        </g>
        <g transform="rotate(-22 90 25)">
          <path className="cf-fill-paper" d="M84 16h12l4 6v11H80V22z" />
          <circle cx="90" cy="22" r="1.8" fill="#0d100e" />
        </g>
      </g>
    </svg>
  );
}
