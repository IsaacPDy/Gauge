import { formatPercent } from "@/lib/units";

const SEGMENTS = 14;
const CX = 70;
const CY = 66;
const R_OUTER = 60;
const R_INNER = 45;
/** Gap between segments, in radians. */
const GAP = 0.035;

/** Same bands as the usage bars: 90%+ critical, 75%+ warning, 50%+ info, otherwise ok. */
export function gaugeColor(percent: number | null): string {
  if (percent === null) return "var(--faint)";
  if (percent >= 90) return "var(--crit)";
  if (percent >= 75) return "var(--warn)";
  if (percent >= 50) return "var(--info)";
  return "var(--ok)";
}

function segmentPath(i: number): string {
  const a0 = Math.PI + (i * Math.PI) / SEGMENTS + GAP;
  const a1 = Math.PI + ((i + 1) * Math.PI) / SEGMENTS - GAP;
  const p = (r: number, a: number) => `${(CX + r * Math.cos(a)).toFixed(2)} ${(CY + r * Math.sin(a)).toFixed(2)}`;
  return `M${p(R_OUTER, a0)} A${R_OUTER} ${R_OUTER} 0 0 1 ${p(R_OUTER, a1)} L${p(R_INNER, a1)} A${R_INNER} ${R_INNER} 0 0 0 ${p(R_INNER, a0)}Z`;
}

/** Number of lit segments for a percentage; any usage lights at least one. */
export function litSegments(percent: number | null, segments = SEGMENTS): number {
  if (percent === null || percent <= 0) return 0;
  return Math.max(1, Math.min(segments, Math.round((percent / 100) * segments)));
}

/**
 * Segmented half-circle gauge. Segments between current and projected usage are drawn faintly.
 * The percentage is always printed, so the meaning never depends on color alone.
 */
export function Gauge({ percent, projectedPercent, label }: { percent: number | null; projectedPercent?: number | null; label: string }) {
  const color = gaugeColor(percent);
  const lit = litSegments(percent);
  const projected = projectedPercent === null || projectedPercent === undefined ? lit : Math.max(lit, litSegments(projectedPercent));
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.max(100, Math.ceil(percent ?? 0))}
      aria-valuenow={percent === null ? undefined : Math.round(percent)}
      aria-valuetext={percent === null ? "Unknown" : `${formatPercent(percent)} used`}
    >
      <svg viewBox="0 0 140 74" className="mx-auto block w-full max-w-44" aria-hidden>
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <path
            key={i}
            d={segmentPath(i)}
            fill={i < lit ? color : i < projected ? color : "var(--surface-2)"}
            fillOpacity={i < lit ? 1 : i < projected ? 0.3 : 1}
            stroke={i < lit ? "none" : "var(--border)"}
            strokeWidth={0.75}
          />
        ))}
        <text x={CX} y={CY - 2} textAnchor="middle" className="num" style={{ fontSize: 22, fontWeight: 600, fill: "var(--text)" }}>
          {percent === null ? "—" : formatPercent(percent)}
        </text>
      </svg>
    </div>
  );
}
