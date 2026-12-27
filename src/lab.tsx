import { useState, useEffect } from "react";
import { ArrowRight, Play, Printer, RefreshCw } from "lucide-react";
import type { Case, Metrics } from "./main";
import { fmt } from "./charts";
import "./lab.css";

type Data = {
  size: number;
  analytic: number;
  estimated: number;
  se: number;
  mean: number;
  p99: number;
  ci: number[][];
  obs: number[];
  diagnostics: { name: string; qq: number[]; pp: number[] }[];
  tails: {
    p: number;
    threshold: number;
    n: number;
    shape: number;
    scale: number;
    q: number;
  }[];
  hist: {
    year: number;
    count: number;
    gross: number;
    actual: number;
    prior: number;
    recent: number;
  }[];
};
type Sens = {
  factors: number[];
  frequencies: number[];
  cells: number[][];
  breach: number | null;
};
type Projection = {
  quote: number;
  extra: number;
  rows: { year: number; ruin: number[]; median: number[]; band: number[] }[];
};
type Props = { c: Case; unit: string };
const palette = ["#36cda9", "#ab91fa", "#f3b25f"];
function Plot({
  names,
  series,
  labels,
  percent = false,
}: {
  names: string[];
  series: number[][];
  labels: string[];
  percent?: boolean;
}) {
  const [hover, set] = useState<number>();
  const hi = Math.max(0.001, ...series.flat()),
    lo = Math.min(0, ...series.flat());
  const x = (i: number) => 69 + (622 * i) / (labels.length - 1),
    y = (n: number) => 218 - (194 * (n - lo)) / (hi - lo);
  return (
    <>
      <div className="legend plotkeys">
        {names.map((s, i) => (
          <span key={s}>
            <i className="dot" style={{ background: palette[i] }} />
            {s}
            {hover !== undefined
              ? " · " + fmt(series[i][hover]) + (percent ? "%" : "")
              : ""}
          </span>
        ))}
      </div>
      <svg
        className="lineplot"
        viewBox="0 0 720 254"
        aria-label={names.join(", ")}
        role="img"
        onPointerLeave={() => set(undefined)}
        onPointerMove={(e) => {
          const b = e.currentTarget.getBoundingClientRect();
          set(
            Math.max(
              0,
              Math.min(
                labels.length - 1,
                Math.round(
                  ((((e.clientX - b.left) / b.width) * 720 - 69) / 622) *
                    (labels.length - 1),
                ),
              ),
            ),
          );
        }}
      >
        {[0, 1, 2, 3, 4].map((i) => {
          const n = lo + ((hi - lo) * i) / 4;
          return (
            <g key={i}>
              <text x="60" y={y(n) + 4} textAnchor="end">
                {+n.toPrecision(3)}
                {percent ? "%" : ""}
              </text>
              <line
                x1="69"
                x2="691"
                y1={y(n)}
                y2={y(n)}
                stroke="var(--line)"
                strokeDasharray="4 4"
              />
            </g>
          );
        })}
        {labels.map(
          (label, i) =>
            i % Math.ceil(labels.length / 10) === 0 && (
              <text key={i} x={x(i)} y="241" textAnchor="middle">
                {label}
              </text>
            ),
        )}
        {series.map((a, i) => (
          <polyline
            className="trace"
            key={i}
            fill="none"
            strokeWidth="2.8"
            strokeLinejoin="round"
            stroke={palette[i]}
            points={a.map((n, k) => x(k) + "," + y(n)).join(" ")}
          />
        ))}
        {hover !== undefined && (
          <>
            <line
              x1={x(hover)}
              x2={x(hover)}
              y1="17"
              y2="219"
              stroke="var(--muted)"
            />
            {series.map((a, i) => (
              <circle
                key={i}
                cx={x(hover)}
                cy={y(a[hover])}
                r="5"
                fill={palette[i]}
              />
            ))}
            <text textAnchor="middle" x={x(hover)} y="13">
              {labels[hover]}
            </text>
          </>
        )}
      </svg>
    </>
  );
}
function Stats({ items }: { items: [string, string][] }) {
  return (
    <div className="statline">
      {items.map(([k, v]) => (
        <div key={k}>
          {k}
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  );
}
function Grid({ head, rows }: { head: string[]; rows: (number | string)[][] }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {head.map((s) => (
              <th key={s}>{s}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Async<T>({
  path,
  data,
  render,
}: {
  path: string;
  data: object;
  render: (t: T) => React.ReactNode;
}) {
  const [result, set] = useState<T>(),
    [error, warn] = useState("");
  useEffect(() => {
    const ctl = new AbortController();
    fetch("/api/" + path, {
      method: "POST",
      body: JSON.stringify(data),
      headers: { "Content-Type": "application/json" },
      signal: ctl.signal,
    })
      .then(async (r) => {
        const b = await r.json();
        if (!r.ok)
          throw Error(
            typeof b.detail === "string"
              ? b.detail
              : b.detail?.[0]?.loc?.at(-1) + " · " + b.detail?.[0]?.msg,
          );
        set(b);
      })
      .catch((e) => {
        if (!ctl.signal.aborted) warn(e.message);
      });
    return () => ctl.abort();
  }, [path, data]);
  return error ? (
    <p className="error">{error}</p>
  ) : result ? (
    render(result)
  ) : (
    <div className="progress">
      <RefreshCw />
      Computing results…
    </div>
  );
}
export function Research({ c, unit }: Props) {
  const [index, pick] = useState(0);
  return (
    <Async<Data>
      path="research"
      data={c}
      render={(r) => {
        const f = r.diagnostics[index],
          p = r.obs.map((_, i) => (i + 1) / 100);
        const errors = (k: "prior" | "recent") =>
          fmt(
            r.hist.reduce((a, v) => a + Math.abs(v.actual - v[k]), 0) /
              r.hist.length,
          );
        return (
          <>
            <section>
              <div className="row">
                <h2>Expected annual recovery · {unit}</h2>
                <span
                  className={
                    Math.abs(r.analytic - r.estimated) <= 3 * r.se + 1e-9
                      ? "mint"
                      : "gold"
                  }
                >
                  {Math.abs(r.analytic - r.estimated) <= 3 * r.se + 1e-9
                    ? "Within 3 standard errors"
                    : "Investigate deviation"}
                </span>
              </div>
              <p>
                Before annual stop loss. The benchmark{" "}
                {c.source === "Synthetic"
                  ? "integrates the severity survival curve"
                  : "averages payments over every observed loss"}{" "}
                and multiplies by expected annual frequency.
              </p>
              <Stats
                items={[
                  ["Analytical", fmt(r.analytic, 4)],
                  ["Monte Carlo", fmt(r.estimated, 4)],
                  ["Difference", fmt(r.estimated - r.analytic, 4)],
                  ["Standard error", fmt(r.se, 4)],
                ]}
              />
            </section>
            <section>
              <div className="row">
                <h2>Severity diagnostics</h2>
                <select
                  aria-label="Fitted severity"
                  style={{ width: "auto" }}
                  value={index}
                  onChange={(e) => pick(+e.target.value)}
                >
                  {r.diagnostics.map((o, i) => (
                    <option value={i} key={i}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
              <p>
                {fmt(r.size, 0)}{" "}
                {c.source === "Synthetic" ? "generated" : "recorded"} claims.
                Each 95% interval resamples claim sizes 400 times. It excludes
                uncertainty about annual frequency.
              </p>
              <Stats
                items={[
                  ["Mean", fmt(r.mean)],
                  ["Mean interval", r.ci[0].map((v) => fmt(v)).join(" – ")],
                  ["99th percentile", fmt(r.p99)],
                  [
                    "Percentile interval",
                    r.ci[1].map((v) => fmt(v)).join(" – "),
                  ],
                ]}
              />
              {f && (
                <div className="twins">
                  {[true, false].map((qq) => {
                    const a = qq ? f.qq : p,
                      b = qq ? r.obs : f.pp,
                      hi = Math.max(...a, ...b, 1e-12);
                    return (
                      <div key={String(qq)}>
                        <h2>
                          {qq ? "Q–Q · claim sizes" : "P–P · probabilities"}
                        </h2>
                        <svg
                          viewBox="0 0 360 248"
                          className="lineplot"
                          role="img"
                          aria-label={qq ? "Q-Q plot" : "P-P plot"}
                        >
                          {[0, 0.25, 0.5, 0.75, 1].map((q) => (
                            <g key={q}>
                              <line
                                x1={46}
                                x2={340}
                                y1={218 - q * 202}
                                y2={218 - q * 202}
                                stroke="var(--line)"
                              />
                              <text textAnchor="end" x={39} y={222 - q * 202}>
                                {+(hi * q).toPrecision(3)}
                              </text>
                              <text
                                textAnchor="middle"
                                x={46 + 294 * q}
                                y="239"
                              >
                                {+(hi * q).toPrecision(3)}
                              </text>
                            </g>
                          ))}
                          <path
                            d="M46 218L340 16"
                            stroke="#ac93ed"
                            strokeWidth={2}
                            strokeDasharray="4 4"
                          />
                          {a.map((x, i) => (
                            <circle
                              key={i}
                              cx={46 + (294 * x) / hi}
                              cy={218 - (202 * b[i]) / hi}
                              r={2.7}
                              fill="var(--mint)"
                              opacity={0.8}
                            >
                              <title>
                                {fmt(x, 3)} · {fmt(b[i], 3)}
                              </title>
                            </circle>
                          ))}
                        </svg>
                        <small>
                          {qq
                            ? "Fitted quantile (x) vs observed quantile (y)"
                            : "Empirical probability (x) vs fitted probability (y)"}
                        </small>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
            <section>
              <h2>Extreme value analysis</h2>
              <p>
                Generalised Pareto fits to losses exceeding each threshold.
                Compare the extrapolated 99.9th percentiles to see how sensitive
                tail estimates are. These estimates do not feed the simulation.
              </p>
              {r.tails.length ? (
                <Grid
                  head={[
                    "Threshold",
                    "Amount",
                    "Exceedances",
                    "Shape ξ",
                    "Scale",
                    "99.9% estimate",
                  ]}
                  rows={r.tails.map((t) => [
                    t.p + "%",
                    fmt(t.threshold),
                    t.n,
                    fmt(t.shape, 3),
                    fmt(t.scale),
                    fmt(t.q),
                  ])}
                />
              ) : (
                <p>
                  Requires at least 25 exceedances with three distinct amounts.
                </p>
              )}
            </section>
            <section>
              <h2>Danish fire · annual backtest</h2>
              <p>
                We apply the selected treaty numbers in millions of 1985 DKK to
                the historical sample, independent of your portfolio currency.
                Each forecast uses only earlier years. Eight test years provide
                limited evidence.
              </p>
              {r.hist.length ? (
                <>
                  <Plot
                    names={[
                      "Observed retained",
                      "All prior years",
                      "Previous 3 years",
                    ]}
                    series={(["actual", "prior", "recent"] as const).map(
                      (key) => r.hist.map((row) => row[key]),
                    )}
                    labels={r.hist.map((row) => String(row.year))}
                  />
                  <Stats
                    items={[
                      ["Mean absolute error · all prior", errors("prior")],
                      ["Mean absolute error · trailing", errors("recent")],
                    ]}
                  />
                  <Grid
                    head={[
                      "Year",
                      "Claims",
                      "Gross",
                      "Retained",
                      "All prior",
                      "Trailing 3",
                    ]}
                    rows={r.hist.map((o) => [
                      o.year,
                      o.count,
                      fmt(o.gross),
                      fmt(o.actual),
                      fmt(o.prior),
                      fmt(o.recent),
                    ])}
                  />
                </>
              ) : (
                <p>Run fetch_data.py to enable this backtest.</p>
              )}
            </section>
          </>
        );
      }}
    />
  );
}
export function Sensitivity({ c }: { c: Case }) {
  return (
    <Async<Sens>
      path="sensitivity"
      data={c}
      render={(s) => (
        <section>
          <h2>Reverse stress test</h2>
          <p>
            {s.breach === null
              ? "The shortfall estimate stays within tolerance up to four times base severity."
              : s.breach === 1
                ? "The base estimate already exceeds your shortfall tolerance."
                : "An increase of about " +
                  fmt(100 * (s.breach - 1), 1) +
                  "% in claim size breaches your " +
                  fmt(c.tolerance, 2) +
                  "% tolerance at the original price and frequency."}
          </p>
          <div className="scroll heat">
            <table>
              <thead>
                <tr>
                  <th>Count × size</th>
                  {s.factors.map((f) => (
                    <th key={f}>{fmt(f)}×</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.cells.map((row, i) => (
                  <tr key={i}>
                    <th>{fmt(s.frequencies[i])}×</th>
                    {row.map((v, j) => (
                      <td
                        key={j}
                        className={i === 2 && j === 2 ? "base" : ""}
                        style={{
                          background:
                            "rgba(" +
                            (v > c.tolerance ? "242,109,99" : "57,211,172") +
                            "," +
                            (0.08 +
                              0.4 *
                                Math.sqrt(
                                  v / Math.max(...s.cells.flat(), 0.01),
                                )) +
                            ")",
                        }}
                      >
                        {fmt(v, 3)}%
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Each cell shows shortfall probability. Red exceeds the
            point-estimate limit. The outlined cell is the base case. Columns
            scale claim size and rows scale expected claim count.
          </p>
        </section>
      )}
    />
  );
}
const assumptions = {
  horizon: 10,
  growth: 3,
  inflation: 4,
  interest: 3,
  event_rate: 0.1,
  event_mean: 40,
  event_attach: 10,
  event_limit: 30,
  reinstatements: 1,
  rate: 50,
};
const labels = [
  "Years (2–30)",
  "Premium growth (%)",
  "Claims inflation (%)",
  "Investment return (%)",
  "Events per year",
  "Mean event loss",
  "Event attachment",
  "Event limit",
  "Reinstatements (0–5)",
  "Reinstatement rate (%)",
];
export function Capital({ c, unit }: Props) {
  const [d, edit] = useState(assumptions),
    [run, set] = useState({ ...c, ...assumptions });
  return (
    <>
      <section>
        <div className="row">
          <h2>Catastrophe assumptions · {unit}</h2>
          <button className="primary" onClick={() => set({ ...c, ...d })}>
            <Play />
            Project
          </button>
        </div>
        <p>
          These settings apply only to this experiment. Add a separate
          catastrophe exposure to the active portfolio and compare three
          strategies on the same 20,000 paths.
        </p>
        <div className="fields">
          {Object.entries(d).map(([key, v], i) => (
            <label key={key}>
              {labels[i]}
              <input
                type="number"
                step="any"
                value={Number.isFinite(v) ? v : ""}
                onChange={(e) => edit({ ...d, [key]: e.target.valueAsNumber })}
              />
            </label>
          ))}
        </div>
      </section>
      {Object.entries(d).some(([k, v]) => v !== run[k as keyof typeof d]) ? (
        <p>Choose Project to update results.</p>
      ) : (
        <Async<Projection>
          key={JSON.stringify(run)}
          data={run}
          path="capital"
          render={(r) => {
            const end = r.rows.at(-1)!,
              years = r.rows.map((s) => "Y" + s.year),
              names = [
                "No protection",
                "Current cover",
                "Current + catastrophe",
              ];
            return (
              <>
                <section>
                  <h2>
                    Chance of a negative year-end balance by year {end.year}
                  </h2>
                  <Stats
                    items={names.map((n, i) => [n, fmt(end.ruin[i], 3) + "%"])}
                  />
                  <Plot
                    names={names}
                    series={names.map((_, i) => r.rows.map((s) => s.ruin[i]))}
                    labels={years}
                    percent
                  />
                </section>
                <section>
                  <h2>Surplus with catastrophe cover · {unit}</h2>
                  <Plot
                    names={["Median", "5th percentile", "95th percentile"]}
                    labels={years}
                    series={[1, 0, 2].map((i) => r.rows.map((s) => s.band[i]))}
                  />
                  <Stats
                    items={[
                      ["Base event premium", fmt(r.quote)],
                      ["Average reinstatement cost, base units", fmt(r.extra)],
                    ]}
                  />
                  <p>
                    We resample ordinary annual losses with replacement.
                    Independent Poisson catastrophes have lognormal size with
                    log standard deviation 1. Each event can recover up to its
                    limit. Annual capacity equals one limit plus reinstatements.
                    Replacement cost is proportional to restored capacity at the
                    selected rate.
                  </p>
                  <p>
                    Claims, treaty prices and limits grow with inflation.
                    Premium income grows separately. Positive opening balances
                    earn interest. Paths continue after shortfall, while the
                    shortfall indicator records any negative year-end balance.
                    This model excludes within-year timing and borrowing costs.
                  </p>
                </section>
              </>
            );
          }}
        />
      )}
    </>
  );
}

export function Brief({
  validation,
  c,
  a,
  b,
  unit,
}: {
  c: Case;
  a: Metrics;
  b: Metrics;
  validation: Metrics;
  unit: string;
}) {
  const check = c.conservative ? validation.interval[1] : validation.ruin;
  const current = c.conservative ? a.interval[1] : a.ruin;
  const t = c.terms;
  return (
    <section className="brief">
      <div className="row">
        <span className="eyebrow">
          INSURANCE RISK CALCULATOR / DECISION NOTE
        </span>
        <button onClick={() => window.print()}>
          <Printer />
          Print / PDF
        </button>
      </div>
      <h1>
        {a.price > c.budget || current > c.tolerance || check > c.tolerance
          ? "Review the proposed cover"
          : "The proposed cover meets both modelled limits"}
      </h1>
      <p>
        {c.source} · {fmt(c.years, 0)} simulated years · Seed {c.seed} · Figures
        in {unit}
      </p>
      <Stats
        items={[
          ["Annual quote", fmt(a.price)],
          ["Expected profit", fmt(a.profit)],
          ["Shortfall", fmt(a.ruin, 3) + "%"],
          ["99.5% tail mean", fmt(a.tail)],
        ]}
      />
      <h2>Decision</h2>
      <p>
        At the same price on {fmt(c.years, 0)} fresh years, the assessed risk is{" "}
        {fmt(check, 3)}%. This {check > c.tolerance ? "exceeds" : "meets"} the
        risk limit. The shortfall frequency is {fmt(validation.ruin, 3)}% (95%
        interval{" "}
        {validation.interval
          .map((n) => fmt(Math.max(n, 0), 3) + "%")
          .join(" – ")}
        ).
      </p>
      <p>
        Cover{" "}
        {a.price > c.budget
          ? "exceeds budget by "
          : "leaves a budget margin of "}
        {fmt(Math.abs(a.price - c.budget))} {unit}. The{" "}
        {c.conservative
          ? "upper confidence bound"
          : "estimated shortfall probability"}{" "}
        is {fmt(current, 3)}% against a limit of {fmt(c.tolerance, 3)}%. Buying
        the treaty costs {fmt(b.profit - a.profit)} in expected profit after
        allowing for recoveries.
      </p>
      <Grid
        head={[
          "Strategy",
          "Profit",
          "VaR 99.5%",
          "TVaR 99.5%",
          "Shortfall",
          "RAROC",
        ]}
        rows={[b, a].map((s, i) => [
          i ? "Current" : "Unprotected",
          fmt(s.profit),
          fmt(s.var),
          fmt(s.tail),
          fmt(s.ruin, 3) + "%",
          s.raroc == null ? "—" : fmt(s.raroc) + "%",
        ])}
      />
      <h2>Terms and assumptions</h2>
      <p>
        Quota share {t.quota}%. Per-claim cover reimburses {t.lower}% between{" "}
        {fmt(t.attachment)} and {fmt(t.split)}, then {t.upper}% to{" "}
        {fmt(t.ceiling)}. Annual stop loss{" "}
        {t.limit ? fmt(t.limit) + " above " + fmt(t.stop) : "is off"}.
      </p>
      <p>
        {c.count_model} frequency with mean {c.frequency}
        {c.count_model === "Negative binomial"
          ? " and dispersion " + c.dispersion
          : ""}
        . {c.family} severity
        {c.source === "Synthetic"
          ? " with mean " + c.mean + " and CV " + c.cv
          : ""}
        . Premium {c.premium}, expenses {c.expense}%, capital {c.capital},
        loading {c.loading}%.
      </p>
      <h2>Limitations</h2>
      <p>
        RAROC divides expected profit by the difference between retained 99.5%
        VaR and mean loss. Shortfall means negative year-end surplus. The model
        assumes independent claims and expected-value pricing. It excludes
        market capacity, taxes, commission, settlement timing and the separate
        catastrophe experiment. This research estimate is not a market quote.
      </p>
    </section>
  );
}

export function Start({ go }: { go: (i: number) => void }) {
  return (
    <>
      <section className="intro">
        <div className="eyebrow">INTERACTIVE CASE STUDY</div>
        <h1>How much risk should an insurer keep?</h1>
        <p>
          Follow a property insurer from its first quote to the decision to buy
          cover. The walkthrough uses your current inputs.
        </p>
        <button className="primary" onClick={() => go(0)}>
          Explore the portfolio <ArrowRight />
        </button>
      </section>
      <div className="steps">
        {[
          [
            "Trace a single claim",
            "Move the claim slider through both layers. Watch which part stays with the insurer.",
            2,
          ],
          [
            "Compare the options",
            "Choose an objective and find the highest-ranked feasible cover. Check it on fresh years.",
            4,
          ],
          [
            "Find the breaking point",
            "See how much severity needs to rise before the risk limit fails.",
            5,
          ],
          [
            "Look beyond one year",
            "Add a catastrophe treaty and project the chance of running out of capital.",
            9,
          ],
          [
            "Challenge the assumptions",
            "Inspect tail estimates and forecast historical fire losses without using future data.",
            8,
          ],
          [
            "Present a decision",
            "Take the current treaty and its trade-offs into a printable one-page note.",
            10,
          ],
        ].map(([title, desc, i], j) => (
          <section key={j}>
            <div className="eyebrow">0{j + 1}</div>
            <h2>{title}</h2>
            <p>{desc}</p>
            <button className="link" onClick={() => go(Number(i))}>
              Open <ArrowRight />
            </button>
          </section>
        ))}
      </div>
    </>
  );
}
