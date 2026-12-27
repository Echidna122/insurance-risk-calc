import { useState } from "react";
import {
  ArrowRight,
  ChartNoAxesCombined,
  Check,
  Download,
  TriangleAlert,
} from "lucide-react";
import { fmt, type Terms } from "./charts";
import type { Case, Choice, Metrics } from "./main";

const pct = (x: number) => fmt(x, 3) + "%";
const signed = (x: number) => (x > 0 ? "+" : "") + fmt(x);
const objectives = {
  profit: "Highest expected profit",
  tail: "Lowest 99.5% TVaR",
  shortfall: "Lowest shortfall probability",
};
function description(t: Terms) {
  const parts = [];
  if (t.quota) parts.push(t.quota + "% quota share");
  if (t.lower === 100 && t.upper === 100)
    parts.push(fmt(t.ceiling - t.attachment) + " above " + fmt(t.attachment));
  else {
    if (t.lower)
      parts.push(
        t.lower +
          "% of " +
          fmt(t.split - t.attachment) +
          " above " +
          fmt(t.attachment),
      );
    if (t.upper)
      parts.push(
        t.upper + "% of " + fmt(t.ceiling - t.split) + " above " + fmt(t.split),
      );
  }
  if (t.limit) parts.push("Annual " + fmt(t.limit) + " above " + fmt(t.stop));
  return parts.join(" · ") || "No cover";
}
function risk(c: Case, r: Metrics) {
  return c.conservative ? r.interval[1] : r.ruin;
}

function explain(t: Terms, unit: string) {
  const amount = (n: number) =>
    unit === "₹ Cr" ? "₹" + fmt(n) + " crore" : fmt(n) + " " + unit;
  const text: string[] = [];
  if (t.quota) text.push("The reinsurer pays " + t.quota + "% of every claim.");
  if (t.lower === 100 && t.upper === 100)
    text.push(
      "For each " +
        (t.quota ? "remaining " : "") +
        "claim, the insurer keeps the first " +
        amount(t.attachment) +
        " and the reinsurer covers the next " +
        amount(t.ceiling - t.attachment) +
        ". The insurer keeps any excess.",
    );
  else if (t.lower || t.upper)
    text.push(
      "The per-claim layers reimburse " +
        t.lower +
        "% from " +
        amount(t.attachment) +
        " to " +
        amount(t.split) +
        " and " +
        t.upper +
        "% from there to " +
        amount(t.ceiling) +
        ".",
    );
  if (t.limit)
    text.push(
      "Once annual retained losses reach " +
        amount(t.stop) +
        ", the reinsurer covers up to another " +
        amount(t.limit) +
        ".",
    );
  return (
    text.join(" ") ||
    "The insurer keeps all claims and pays no reinsurance premium."
  );
}
export function Status({
  validation,
  c,
  a,
  unit,
  open,
}: {
  c: Case;
  a: Metrics;
  validation: Metrics;
  unit: string;
  open: () => void;
}) {
  const over = a.price - c.budget,
    above = risk(c, a) - c.tolerance,
    good = over <= 0 && above <= 0 && risk(c, validation) <= c.tolerance;
  return (
    <div className={"notice " + (good ? "clear" : "")}>
      {good ? <Check /> : <TriangleAlert />}
      <div>
        <strong>
          {good
            ? "Within both limits"
            : over > 0 && above > 0
              ? "Both limits exceeded"
              : over > 0
                ? "Over budget"
                : above > 0
                  ? "Shortfall limit exceeded"
                  : "Failed independent check"}
        </strong>
        <span>
          {fmt(Math.abs(over))} {unit}{" "}
          {over > 0 ? "above budget" : "budget remaining"} ·{" "}
          {c.conservative ? "Upper 95% bound" : "Shortfall"} {pct(risk(c, a))}{" "}
          against {pct(c.tolerance)} limit · Independent check{" "}
          {pct(risk(c, validation))}
        </span>
      </div>
      <button className="link" onClick={open}>
        Compare cover <ArrowRight />
      </button>
    </div>
  );
}

export function Example({ t, unit }: { t: Terms; unit: string }) {
  const [loss, set] = useState(10);
  if (
    !Object.values(t).every(Number.isFinite) ||
    t.attachment < 0 ||
    t.split <= t.attachment ||
    t.ceiling <= t.split ||
    [t.lower, t.upper, t.quota].some((x) => x < 0 || x > 100)
  )
    return null;
  const q = (loss * t.quota) / 100,
    rest = loss - q;
  const layer = (low: number, high: number, p: number) =>
    (Math.max(0, Math.min(rest, high) - low) * p) / 100;
  const first = layer(t.attachment, t.split, t.lower),
    second = layer(t.split, t.ceiling, t.upper);
  const parts = [Math.max(0, rest - first - second), q, first, second];
  return (
    <div className="example">
      <div className="row">
        <strong>Who pays this claim?</strong>
        <strong>
          {fmt(loss)} {unit}
        </strong>
      </div>
      <input
        type="range"
        aria-label="Example claim"
        min="0"
        max={Math.max(20, t.ceiling * 2)}
        step="any"
        value={loss}
        onChange={(e) => set(+e.target.value)}
      />
      <div className="stack">
        {parts.map((v, i) => (
          <i
            className={"piece" + i}
            key={i}
            style={{ width: (v / (loss || 1)) * 100 + "%" }}
          />
        ))}
      </div>
      {parts.map((v, i) => (
        <div key={i} className="allocation">
          <i className={"dot piece" + i} />
          {["Insurer", "Quota share", "Layer 1", "Layer 2"][i]}
          <strong>{fmt(v)}</strong>
        </div>
      ))}
      <small>
        Before annual stop loss. Drag the slider to test the per-claim layers.
      </small>
    </div>
  );
}

function exportGrid(rows: Choice[], c: Case, unit: string) {
  const header = [
    "rank",
    "refined",
    "unit",
    "objective",
    "budget",
    "max_shortfall_pct",
    "upper_bound_screen",
    "feasible",
    "quota_pct",
    "attachment",
    "split",
    "ceiling",
    "lower_pct",
    "upper_pct",
    "stop",
    "limit",
    "price",
    "profit",
    "shortfall_pct",
    "upper95_pct",
    "tvar995",
    "validation_profit",
    "validation_shortfall_pct",
    "validation_upper95_pct",
    "profit_change_low",
    "profit_change_high",
  ];
  const csv = [
    header,
    ...rows.map((r, i) => [
      i + 1,
      r.refined,
      unit,
      c.objective || "profit",
      c.budget,
      c.tolerance,
      !!c.conservative,
      r.feasible,
      r.terms.quota,
      r.terms.attachment,
      r.terms.split,
      r.terms.ceiling,
      r.terms.lower,
      r.terms.upper,
      r.terms.stop,
      r.terms.limit,
      r.price,
      r.profit,
      r.ruin,
      r.interval[1],
      r.tail,
      r.validation?.profit,
      r.validation?.ruin,
      r.validation?.interval[1],
      r.profit_change?.[0],
      r.profit_change?.[1],
    ]),
  ]
    .map((r) => r.join(","))
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv" }));
  a.download = "programme-search.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function Search({
  d,
  edit,
  busy,
  search,
  unit,
}: {
  d: Case;
  edit: (next: Case) => void;
  busy: string;
  search: () => void;
  unit: string;
}) {
  return (
    <section className="search">
      <div className="fields">
        <label>
          Objective
          <select
            value={d.objective || "profit"}
            onChange={(e) =>
              edit({ ...d, objective: e.target.value as Case["objective"] })
            }
          >
            {Object.entries(objectives).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {(["budget", "tolerance"] as const).map((k, i) => (
          <label key={k}>
            {i ? "Maximum shortfall (%)" : "Treaty budget (" + unit + ")"}
            <input
              type="number"
              step="any"
              min={0}
              value={Number.isFinite(d[k]) ? d[k] : ""}
              onChange={(e) => edit({ ...d, [k]: e.target.valueAsNumber })}
            />
          </label>
        ))}
        <button className="primary" disabled={!!busy} onClick={search}>
          <ChartNoAxesCombined />
          Find best cover
        </button>
      </div>
      <div className="checks">
        <label>
          <input
            type="checkbox"
            checked={!!d.refine}
            onChange={(e) => edit({ ...d, refine: e.target.checked })}
          />{" "}
          Refine with differential evolution
        </label>
        <label>
          <input
            type="checkbox"
            checked={!!d.include_stop}
            onChange={(e) => edit({ ...d, include_stop: e.target.checked })}
          />{" "}
          Include annual stop loss alternatives
        </label>
        <label>
          <input
            type="checkbox"
            checked={!!d.conservative}
            onChange={(e) => edit({ ...d, conservative: e.target.checked })}
          />{" "}
          Screen using the upper 95% shortfall bound
        </label>
      </div>
    </section>
  );
}

export function Optim({
  rows,
  c,
  select,
  unit,
  current,
}: {
  rows: Choice[];
  c: Case;
  select: (t: Terms) => void;
  unit: string;
  current: Metrics;
}) {
  const [index, pick] = useState(0);
  const [only, filter] = useState(false);
  const best = rows[0],
    r = rows[index],
    v = best.validation,
    ref = best.benchmark;
  const eligible = rows.filter((s) => s.feasible);
  const affordable = rows.filter((s) => s.price <= c.budget);
  const lowest = Math.min(...affordable.map((s) => s.assessed));
  const cheapest = Math.min(
    ...rows.filter((s) => s.assessed <= c.tolerance).map((s) => s.price),
  );
  const objective = c.objective || "profit";
  const max = Math.max(...rows.map((s) => s.assessed), 0.01) * 1.04;
  const low = Math.min(...rows.map((s) => s.profit)),
    high = Math.max(...rows.map((s) => s.profit)),
    pad = (high - low || 1) * 0.08;
  const x = (s: Choice) => (s.assessed / max) * 100;
  const y = (s: Choice) =>
    ((s.profit - low + pad) / (high - low + 2 * pad)) * 100;
  const frontier = affordable
    .filter(
      (s) =>
        !affordable.some(
          (o) =>
            o.assessed <= s.assessed &&
            o.profit >= s.profit &&
            (o.assessed < s.assessed || o.profit > s.profit),
        ),
    )
    .sort((a, b) => a.assessed - b.assessed);
  const passes = v && risk(c, v) <= c.tolerance;
  const range = best.profit_change;
  return (
    <>
      <section className="rec">
        <div className="row">
          <div className="eyebrow">
            {eligible.length} of {rows.length} feasible ·{" "}
            {objectives[objective]}
          </div>
          <button className="link" onClick={() => exportGrid(rows, c, unit)}>
            <Download />
            Search CSV
          </button>
        </div>
        {v && ref && range ? (
          <>
            <h2>
              {passes
                ? "Best feasible programme"
                : "Search winner failed the independent risk check"}
            </h2>
            <div className="decisionTitle">
              {description(best.terms)} <small>({unit})</small>
            </div>
            <p>
              {explain(best.terms, unit)}{" "}
              {Math.abs(best.price - current.price) < 0.005
                ? "The quote is unchanged."
                : "The quote is " +
                  fmt(Math.abs(best.price - current.price)) +
                  " " +
                  unit +
                  (best.price < current.price ? " lower" : " higher") +
                  " than your current cover."}{" "}
              {passes
                ? "The independent check stays within your limit."
                : "The independent check exceeds your limit. Review this selection before applying it."}
            </p>
            <div className="statline">
              <div>
                Quoted cost
                <strong>
                  {fmt(best.price)} {unit}
                </strong>
              </div>
              <div>
                Validation shortfall
                <strong className={passes ? "mint" : "gold"}>
                  {pct(v.ruin)}
                </strong>
              </div>
              <div>
                95% shortfall interval
                <strong>
                  {pct(Math.max(0, v.interval[0]))} – {pct(v.interval[1])}
                </strong>
              </div>
              <div>
                Profit change · 95% interval
                <strong>
                  {signed(range[0])} to {signed(range[1])}
                </strong>
              </div>
            </div>
            <details>
              <summary>How did the independent check work?</summary>
              <p>
                Both treaties used the same {fmt(c.years, 0)} fresh years at
                seed {c.seed + 1}, holding prices fixed. Current cover earned{" "}
                {fmt(ref.profit)} against {fmt(v.profit)} {unit} for the
                selection. The paired profit interval uses the standard error of
                annual differences. The Wilson interval measures simulation
                uncertainty in shortfall. Neither captures model uncertainty.
              </p>
            </details>
          </>
        ) : (
          <>
            <h2>No tested programme meets both constraints</h2>
            <p>
              The lowest {c.conservative ? "upper bound" : "shortfall"} within
              budget is {pct(lowest)}.{" "}
              {Number.isFinite(cheapest)
                ? "The cheapest tested option meeting your risk limit costs " +
                  fmt(cheapest) +
                  " " +
                  unit +
                  "."
                : "Even without a cost limit, every tested option exceeds the risk limit."}
            </p>
          </>
        )}
      </section>
      <div className="duo decisionGrid">
        <section>
          <h2>Risk and return</h2>
          <p>
            Higher points earn more. The line connects efficient choices within
            budget.
          </p>
          <div className="legend">
            <i className="dot d2" />
            Feasible <i className="dot d1" />
            Outside limits
          </div>
          <small>Expected profit ({unit})</small>
          <div className="scatter frontier">
            {[0, 25, 50, 75, 100].map((t) => (
              <span className="tick" key={t} style={{ bottom: t + "%" }}>
                {
                  +(low - pad + (t / 100) * (high - low + 2 * pad)).toPrecision(
                    3,
                  )
                }
              </span>
            ))}
            {[0, 25, 50, 75, 100].map((t) => (
              <span className="xtick" key={t} style={{ left: t + "%" }}>
                {+((max * t) / 100).toPrecision(3)}%
              </span>
            ))}
            {c.tolerance < max && (
              <div
                className="riskline"
                style={{ left: (c.tolerance / max) * 100 + "%" }}
                title="Shortfall limit"
              />
            )}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              <polyline
                points={frontier
                  .map((s) => x(s) + "," + (100 - y(s)))
                  .join(" ")}
                fill="none"
                stroke="#69c6bd"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {rows.map((s, i) => (
              <button
                key={i}
                aria-label={"Programme " + (i + 1)}
                title={
                  "#" +
                  (i + 1) +
                  " · " +
                  fmt(s.profit) +
                  " profit · " +
                  pct(s.assessed) +
                  " risk"
                }
                onClick={() => pick(i)}
                className={
                  (i === index ? "picked " : "") + (s.feasible ? "ok" : "")
                }
                style={{ bottom: y(s) + "%", left: x(s) + "%" }}
              />
            ))}
          </div>
          <small className="axis">
            {c.conservative ? "Upper 95% bound" : "Shortfall probability"}
            {c.tolerance < max ? " · dashed line marks the limit" : ""}
          </small>
        </section>
        <section className="inspector">
          <div className="row">
            <h2>Programme {index + 1}</h2>
            <span className={r.feasible ? "mint" : "gold"}>
              {r.feasible ? "Feasible" : "Outside limits"}
            </span>
          </div>
          <p>{description(r.terms)}</p>
          {[
            ["Quote", fmt(r.price)],
            ["Expected profit", fmt(r.profit)],
            ["RAROC", r.raroc === null ? "—" : fmt(r.raroc) + "%"],
            ["Worst 0.5% mean", fmt(r.tail)],
            ["Shortfall", pct(r.ruin)],
            ["Upper 95% bound", pct(r.interval[1])],
          ].map(([label, value]) => (
            <div key={label} className="row">
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
          {!r.feasible && (
            <p className="gold">
              {r.price > c.budget
                ? "Over budget by " +
                  fmt(r.price - c.budget) +
                  " " +
                  unit +
                  ". "
                : ""}
              {r.assessed > c.tolerance
                ? "Risk limit exceeded by " +
                  fmt(r.assessed - c.tolerance, 3) +
                  " pp."
                : ""}
            </p>
          )}
          {index === 0 && v && !passes && (
            <p className="gold">
              Validation exceeds tolerance. Apply only for analysis.
            </p>
          )}
          <button className="primary" onClick={() => select(r.terms)}>
            Apply & simulate
            <ArrowRight />
          </button>
        </section>
      </div>
      <section>
        <div className="row">
          <h2>All programmes · {unit}</h2>
          <button onClick={() => filter(!only)}>
            {only ? "Show all" : "Feasible only"}
          </button>
        </div>
        <div className="scroll results">
          <table>
            <thead>
              <tr>
                {[
                  "Programme",
                  "Cost",
                  "Profit",
                  "TVaR",
                  "Shortfall",
                  "Screen",
                ].map((v) => (
                  <th key={v}>{v}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((s, i) =>
                only && !s.feasible ? null : (
                  <tr key={i} className={index === i ? "highlight" : ""}>
                    <td>
                      <button
                        className="link"
                        onClick={() => {
                          pick(i);
                          document
                            .querySelector(".decisionGrid")
                            ?.scrollIntoView({ block: "center" });
                        }}
                      >
                        #{i + 1} · {description(s.terms)}
                        {s.refined ? " · Refined" : ""}
                      </button>
                    </td>
                    <td>{fmt(s.price)}</td>
                    <td>{fmt(s.profit)}</td>
                    <td>{fmt(s.tail)}</td>
                    <td>{pct(s.ruin)}</td>
                    <td>
                      {s.feasible
                        ? "Pass"
                        : [
                            s.price > c.budget ? "Budget" : "",
                            s.assessed > c.tolerance ? "Risk" : "",
                          ]
                            .filter(Boolean)
                            .join(" + ")}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
          {only && !eligible.length && <p>No feasible results.</p>}
        </div>
      </section>
    </>
  );
}
