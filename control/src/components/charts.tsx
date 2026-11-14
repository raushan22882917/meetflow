/** Dependency-free SVG charts (server-rendered). */

export function BarChart({ data, height = 160, color = "#38bdf8", label }: { data: { day: string; n: number }[]; height?: number; color?: string; label: string }) {
  if (!data.length) return <p className="text-sm text-neutral-500">No timestamped rows to chart.</p>;
  const max = Math.max(1, ...data.map((d) => d.n));
  const w = 100 / data.length;
  const ticks = [0, Math.round(max / 2), max];
  return (
    <figure aria-label={label}>
      <div className="flex gap-2">
        <div className="flex flex-col justify-between py-0.5 text-right text-[10px] text-neutral-500" style={{ height }}>{[...ticks].reverse().map((t) => <span key={t}>{t}</span>)}</div>
        <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }} role="img">
          {ticks.map((t) => <line key={t} x1="0" x2="100" y1={height - (t / max) * height} y2={height - (t / max) * height} stroke="rgba(255,255,255,0.06)" strokeWidth="0.3" vectorEffect="non-scaling-stroke" />)}
          {data.map((d, i) => {
            const h = (d.n / max) * (height - 2);
            return <rect key={d.day} x={i * w + w * 0.15} y={height - h} width={w * 0.7} height={Math.max(h, d.n ? 1 : 0)} rx="0.6" fill={color} opacity={0.85}><title>{`${d.day}: ${d.n}`}</title></rect>;
          })}
        </svg>
      </div>
      <figcaption className="mt-1.5 flex justify-between pl-6 text-[10px] text-neutral-500"><span>{data[0].day}</span><span>{data[data.length - 1].day}</span></figcaption>
    </figure>
  );
}

export function Sparkline({ values, color = "#38bdf8", width = 96, height = 26 }: { values: number[]; color?: string; width?: number; height?: number }) {
  if (values.length < 2) return <span className="text-xs text-neutral-600">—</span>;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * width},${height - (v / max) * (height - 2) - 1}`).join(" ");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function Delta({ change }: { change: number }) {
  const up = change >= 0;
  return <span className={`text-xs font-medium ${change === 0 ? "text-neutral-400" : up ? "text-emerald-400" : "text-red-400"}`}>{up ? "▲" : "▼"} {Math.abs(Math.round(change * 100))}%</span>;
}

export function Kpi({ label, value, sub, children }: { label: string; value: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="card p-4">
      <p className="label">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-1 text-xs text-neutral-400">{sub}</p>}
      {children}
    </div>
  );
}
