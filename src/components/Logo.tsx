/** AmarMap mark: a pin whose inner ring echoes the red sun on green of Bangladesh. */
export default function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="am-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22c55e" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
        <linearGradient id="am-r" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff6b6b" />
          <stop offset="1" stopColor="#e11d48" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="13" fill="url(#am-g)" />
      <path
        d="M24 10c-6.1 0-11 4.8-11 10.8 0 7.6 9.4 16.1 10.2 16.8a1.2 1.2 0 0 0 1.6 0C25.6 36.9 35 28.4 35 20.8 35 14.8 30.1 10 24 10Z"
        fill="#fff"
      />
      <circle cx="24" cy="21" r="5.2" fill="url(#am-r)" />
    </svg>
  );
}
