import { useState } from "react";
export type Terms = {
  attachment: number;
  split: number;
  ceiling: number;
  lower: number;
  upper: number;
  quota: number;
  stop: number;
  limit: number;
};
export type Chart = {
  x: number[];
  gross: number[];
  net: number[];
  width: number;
};
export const fmt = (v: number, d = 2) =>
  v.toLocaleString("en-US", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
export function Density({
  data,
  cumulative,
  markers,
}: {
  data: Chart;
  cumulative: boolean;
  markers: number[];
}) {
  const [hover, set] = useState<number | null>(null);
  const W = 650,
    H = 245,
    L = 48,
    B = 212;
  const xs = data.x;
  const line = (v: number[]) =>
    v.map((n, i) =>
      cumulative
        ? v.slice(0, i + 1).reduce((a, b) => a + b, 0)
        : [1, 4, 6, 4, 1].reduce((a, k, j) => a + k * (v[i + j - 2] ?? 0), 0) /
          16,
    );
  const g = line(data.gross),
    r = line(data.net);
  const high = cumulative
    ? 100
    : Math.ceil(Math.max(...g, ...r) * 1.08 * 2) / 2;
  const x = (i: number) => L + (i * (W - L - 13)) / (xs.length - 1),
    y = (n: number) => B - (n / high) * (B - 13);
  const path = (v: number[]) =>
    v.map((n, i) => (i ? "L" : "M") + x(i) + " " + y(n)).join(" ");
  return (
    <svg
      className="density"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Annual loss distribution, gross versus retained"
      onPointerLeave={() => set(null)}
      onPointerMove={(e) => {
        const b = e.currentTarget.getBoundingClientRect();
        set(
          Math.max(
            0,
            Math.min(
              xs.length - 1,
              Math.round(
                ((((e.clientX - b.left) * W) / b.width - L) / (W - L - 13)) *
                  (xs.length - 1),
              ),
            ),
          ),
        );
      }}
    >
      <defs>
        {["#aa91ff", "#46dfbb"].map((c, i) => (
          <linearGradient id={"fill" + i} key={i} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor={c} stopOpacity=".37" />
            <stop offset="1" stopColor={c} stopOpacity=".01" />
          </linearGradient>
        ))}
      </defs>
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <line
            x1={L}
            x2={W - 12}
            y1={y((high * i) / 4)}
            y2={y((high * i) / 4)}
            stroke="var(--line)"
            strokeDasharray="4 4"
          />
          <text x={L - 10} y={y((high * i) / 4) + 4} textAnchor="end">
            {+((high * i) / 4).toFixed(2)}%
          </text>
        </g>
      ))}
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <text key={i} x={x((89 * i) / 6)} y={237} textAnchor="middle">
          {+xs[Math.round((89 * i) / 6)].toPrecision(3)}
        </text>
      ))}
      {[g, r].map((v, i) => (
        <g key={i}>
          <path
            d={path(v) + " L" + x(89) + " " + B + " L" + L + " " + B + "Z"}
            fill={"url(#fill" + i + ")"}
          />
          <path
            d={path(v)}
            stroke={i ? "#46dfbb" : "#aa91ff"}
            strokeWidth="2.7"
            fill="none"
            strokeLinejoin="round"
          />
        </g>
      ))}
      {markers.map((v, i) => {
        const pos = x(Math.max(0, (v - xs[0]) / data.width));
        return pos > W - 13 ? null : (
          <line
            key={i}
            x1={pos}
            x2={pos}
            y1={16}
            y2={B}
            stroke={i ? "#46dfbb" : "#aa91ff"}
            strokeWidth="1.5"
            strokeDasharray="5 4"
          >
            <title>{(i ? "Retained" : "Gross") + " VaR " + fmt(v)}</title>
          </line>
        );
      })}
      {hover !== null && (
        <g>
          <line
            x1={x(hover)}
            x2={x(hover)}
            y1="10"
            y2={B}
            stroke="#8392aa"
            strokeDasharray="3 3"
          />
          <g transform={`translate(${x(hover) + (hover > 58 ? -155 : 10)} 20)`}>
            <rect
              width="145"
              height="83"
              fill="#08121e"
              rx="7"
              stroke="#485464"
            />
            {[
              "Loss   " + fmt(xs[hover]),
              "Gross   " + fmt(g[hover]) + "%",
              "Retained   " + fmt(r[hover]) + "%",
            ].map((s, j) => (
              <text key={j} x="12" y={21 + j * 23} style={{ fill: "white" }}>
                {s}
              </text>
            ))}
          </g>
        </g>
      )}
    </svg>
  );
}
export function Tower({
  t,
  change,
}: {
  t: Terms;
  change?: (t: Terms) => void;
}) {
  const [drag, set] = useState<"attachment" | "split" | "ceiling" | null>(null);
  const [scale, rescale] = useState(0);
  const max = drag ? scale : t.ceiling * 1.25;
  const v = [0, t.attachment, t.split, t.ceiling, max];
  return (
    <div
      className="tower"
      onPointerUp={() => set(null)}
      onPointerCancel={() => set(null)}
      onPointerMove={(e) => {
        if (!drag || !change) return;
        const b = e.currentTarget.getBoundingClientRect();
        const i = ["attachment", "split", "ceiling"].indexOf(drag) + 1;
        const p =
          Math.round(((b.bottom - e.clientY) / b.height) * max * 100) / 100;
        change({
          ...t,
          [drag]: Math.max(
            i === 1 ? 0 : v[i - 1] + 0.01,
            Math.min(p, v[i + 1] - 0.01),
          ),
        });
      }}
    >
      {["Retention", "Layer 1", "Layer 2", "Above cover"].map((s, i) => (
        <div
          key={i}
          className={"segment s" + i}
          style={{
            bottom: (v[i] / max) * 100 + "%",
            height: ((v[i + 1] - v[i]) / max) * 100 + "%",
          }}
        >
          {(v[i + 1] - v[i]) / max > 0.125 && (
            <>
              {i === 1 ? t.lower + "%" : i === 2 ? t.upper + "%" : "Retained"}
            </>
          )}
        </div>
      ))}
      {(["attachment", "split", "ceiling"] as const).map((key, i) => (
        <div
          className="handle"
          key={key}
          style={{ bottom: (t[key] / max) * 100 + "%" }}
        >
          <span>{+t[key].toFixed(2)}</span>
          {change && (
            <button
              title={"Drag " + key}
              onPointerDown={(e) => {
                rescale(max);
                set(key);
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
            >
              ＝
            </button>
          )}
        </div>
      ))}
      <div className="towerlabels">
        {["Above cover", "Layer 2", "Layer 1", "Retention"].map((s, i) => (
          <div key={s}>
            <i className={"dot d" + (3 - i)} />
            <div>
              <strong>{s}</strong>
              <small>
                {i === 0
                  ? +t.ceiling.toFixed(2) + " +"
                  : +v[3 - i].toFixed(2) + " – " + +v[4 - i].toFixed(2)}
              </small>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
