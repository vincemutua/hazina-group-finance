/**
 * Stat-tile trend: a 2px line in the de-emphasis grey, with the current
 * period marked by an accent dot (r = 4) wearing a 2px surface ring.
 * Pure SVG, rendered on the server.
 */
export function Sparkline({
  values,
  accent,
  label,
  width = 120,
  height = 36,
}: {
  values: number[];
  accent: string;
  /** Accessible description, e.g. "Money in, last 6 months". */
  label: string;
  width?: number;
  height?: number;
}) {
  if (values.length < 2) return null;
  const pad = 5; // room for the end-dot and its ring
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => pad + (i * (width - pad * 2)) / (values.length - 1);
  const y = (v: number) => pad + (1 - (v - min) / span) * (height - pad * 2);
  const d = values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const last = values.length - 1;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role="img"
      aria-label={label}
      className="overflow-visible"
    >
      <path d={d} fill="none" stroke="var(--viz-deemph)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last)} cy={y(values[last]!)} r={4} fill={accent} stroke="var(--card)" strokeWidth={2} />
    </svg>
  );
}
