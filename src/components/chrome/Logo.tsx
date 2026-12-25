/** SlidePilot mark: a 16:9 frame, two spec lines and a single accent block. */
export function Logo({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden>
      <rect x="1.75" y="3.75" width="16.5" height="12.5" rx="2.5" stroke="currentColor" strokeOpacity="0.9" strokeWidth="1.5" />
      <rect x="4.5" y="6.75" width="3.25" height="3.25" rx="0.75" fill="#3B82F6" />
      <path d="M9.75 7.6h5.5M9.75 10.4h3.5M4.5 13.25h10.75" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2 text-[var(--chrome-text)]">
      <Logo />
      <span className="text-[13px] font-semibold tracking-[-0.01em]">SlidePilot</span>
    </span>
  );
}
