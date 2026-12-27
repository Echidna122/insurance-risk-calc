import { Research, Capital, Sensitivity, Brief, Start } from "./lab";
import {
  Moon,
  Sun,
  Map,
  FlaskConical,
  FileText,
  ChartNoAxesCombined,
} from "lucide-react";
import { Optim, Search, Status, Example } from "./decision";
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  Layers3,
  Database,
  ChartSpline,
  SlidersHorizontal,
  Activity,
  BookOpen,
  PanelLeft,
  ChevronRight,
  Download,
  Bookmark,
  X,
  ArrowUpRight,
  Wallet,
  ShieldCheck,
  TrendingUp,
  Play,
  ArrowDownRight,
  FileSpreadsheet,
  Printer,
  FolderOpen,
  Settings2,
  RotateCcw,
  Check,
  TriangleAlert,
  ArrowRight,
  Library,
  LoaderCircle,
} from "lucide-react";
import { Tower, Density, fmt, Terms, Chart } from "./charts";
import "@fontsource-variable/inter";
import "./style.css";

export type Case = {
  objective: "profit" | "tail" | "shortfall";
  conservative: boolean;
  include_stop: boolean;
  terms: Terms;
  source: string;
  count_model: string;
  dispersion: number;
  refine: boolean;
  family: string;
  frequency: number;
  mean: number;
  cv: number;
  premium: number;
  expense: number;
  capital: number;
  loading: number;
  years: number;
  seed: number;
  budget: number;
  tolerance: number;
  claims: number[];
};
export type Metrics = {
  name?: string;
  price: number;
  loss: number;
  recovery: number;
  profit: number;
  ruin: number;
  var: number;
  tail: number;
  sd: number;
  buffer: number;
  raroc: number | null;
  interval: number[];
  se: number;
  var95: number;
  var99: number;
};
type Result = {
  validation: Metrics;
  base: Metrics;
  active: Metrics;
  comparisons: Metrics[];
  chart: Chart;
  count: number;
  expected: number;
  layers: number[];
};
export type Choice = Metrics & {
  assessed: number;
  benchmark?: Metrics;
  profit_change?: [number, number];
  terms: Terms;
  feasible: boolean;
  refined: boolean;
  validation?: Metrics;
};
type Fit = {
  size: number;
  mean: number;
  max: number;
  p99: number;
  fits: {
    name: string;
    shape: number;
    scale: number;
    ks: number;
    aic: number;
    bic: number;
  }[];
};
const nav = [
  "Overview",
  "Portfolio",
  "Treaty builder",
  "Distribution fit",
  "Optimisation",
  "Stress tests",
  "Saved scenarios",
  "Methodology",
  "Research lab",
  "Capital paths",
  "Decision note",
  "Walkthrough",
];
const icons = [
  LayoutDashboard,
  Database,
  Layers3,
  ChartSpline,
  SlidersHorizontal,
  Activity,
  Library,
  BookOpen,
  FlaskConical,
  ChartNoAxesCombined,
  FileText,
  Map,
];
const titles = [
  "Risk overview",
  "Portfolio settings",
  "Treaty builder",
  "Distribution fit",
  "Programme optimisation",
  "Stress tests",
  "Saved scenarios",
  "Methodology",
  "Research lab",
  "Capital paths",
  "Decision note",
  "Walkthrough",
];
const notes = [
  "",
  "Set annual exposure, income and simulation assumptions.",
  "Build cover in payment order. Amounts use the portfolio unit.",
  "Compare claim size models using maximum likelihood.",
  "Compare expected profit, capital shortfalls and extreme losses within your budget.",
  "Check your programme against adverse changes over one year.",
  "Reopen a local case or import a project file.",
  "How the calculator turns individual claims into risk measures.",
  "Check annual recoveries, tail fits and historical forecast errors.",
  "Project surplus and test catastrophe cover over multiple years.",
  "A printable summary of the last completed simulation.",
  "A guided route through the reinsurance decision.",
];
async function request(path: string, body?: unknown) {
  const r = await fetch(
    "/api/" + path,
    body === undefined
      ? {}
      : body instanceof File
        ? { method: "POST", body }
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          },
  );
  if (!r.ok) {
    const d = (await r.json().catch(() => ({}))).detail;
    throw Error(
      typeof d === "string"
        ? d
        : d?.[0]?.msg || "Calculation failed. Check the local server.",
    );
  }
  return path === "excel" ? r.blob() : r.json();
}
function download(blob: Blob, file: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
function Field({
  label,
  value,
  on,
  step = "any",
}: {
  label: string;
  value: number;
  on: (v: number) => void;
  step?: string;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => on(e.target.valueAsNumber)}
        step={step}
      />
    </label>
  );
}
const pct = (v: number) => fmt(v, 3) + "%";
function compatible(a: Case, b: Case) {
  const keys: (keyof Case)[] = [
    "source",
    "claims",
    "family",
    "frequency",
    "count_model",
    "dispersion",
    "mean",
    "cv",
    "premium",
    "expense",
    "capital",
    "loading",
    "years",
    "seed",
  ];
  return keys.every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));
}
function App({ initial }: { initial: Case }) {
  const [light, theme] = useState(localStorage.getItem("light") === "true");
  useEffect(() => {
    document.documentElement.classList.toggle("light", light);
    localStorage.setItem("light", String(light));
  }, [light]);
  const [page, go] = useState(location.hash === "#tour" ? 11 : 0),
    [closed, collapse] = useState(innerWidth < 950),
    [dialog, open] = useState(""),
    [name, rename] = useState(""),
    [busy, wait] = useState(""),
    [error, warn] = useState("");
  const [c, apply] = useState(initial),
    [d, edit] = useState(initial),
    [res, show] = useState<Result>(),
    [stress, shock] = useState<Metrics[]>(),
    [fit, report] = useState<Fit>(),
    [grid, choices] = useState<Choice[]>(),
    [cdf, toggle] = useState(false);
  const [saved, save] = useState<{ name: string; c: Case; m: Metrics }[]>(() =>
    JSON.parse(localStorage.getItem("irc1") || "[]"),
  );
  const t = d.terms;
  const [quantile, setQuantile] = useState<"var95" | "var99" | "var">("var");
  const confidence = { var95: "95%", var99: "99%", var: "99.5%" }[quantile];
  const [preview, quote] = useState<Metrics>();
  const [invalid, setInvalid] = useState(false);
  useEffect(() => {
    if (page !== 2) return;
    quote(undefined);
    setInvalid(false);
    if (d === c) return;
    let active = true;
    const timer = setTimeout(() => {
      request("preview", d)
        .then((r) => {
          if (active) quote(r);
        })
        .catch(() => {
          if (active) setInvalid(true);
        });
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [page, d, c]);
  const draft = d === c ? res?.active : preview;
  const unit =
    c.source === "Synthetic"
      ? "₹ Cr"
      : c.source === "Danish fire"
        ? "DKK m"
        : "units";
  const money = (n: number) =>
    c.source === "Synthetic" ? "₹" + fmt(n) + " Cr" : fmt(n) + " " + unit;
  function navigate(i: number) {
    if (busy) return;
    go(i);
    edit(c);
    warn("");
    open("");
    if (innerWidth < 950) collapse(true);
    window.scrollTo(0, 0);
  }
  async function task(label: string, fn: () => Promise<void>) {
    wait(label);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait("");
    }
  }
  async function run(input: Case, target = 0) {
    await task("Simulating", async () => {
      const r = await request("overview", input);
      show(r);
      apply(input);
      edit(input);
      go(target);
      open("");
      shock(undefined);
      report(undefined);
      choices(undefined);
      window.scrollTo(0, 0);
    });
  }
  useEffect(() => {
    run(initial, location.hash === "#tour" ? 11 : 0);
    const media = matchMedia("(max-width:950px)");
    const resize = () => collapse(media.matches);
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);
  useEffect(() => {
    if (page === 5 && !stress)
      task("Applying shocks", async () => shock(await request("stress", c)));
    if (page === 3 && !fit)
      task("Fitting distributions", async () =>
        report(await request("fit", c)),
      );
  }, [page, c]);
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") open("");
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  function store(list: typeof saved) {
    try {
      localStorage.setItem("irc1", JSON.stringify(list));
      save(list);
      open("");
    } catch {
      warn("Browser storage is full. Export JSON instead.");
    }
  }
  const field = (key: keyof Case, label: string) => (
    <Field
      label={label}
      value={d[key] as number}
      on={(v) => edit({ ...d, [key]: v })}
    />
  );
  const treaty = (key: keyof Terms, label: string) => (
    <Field
      label={label}
      value={t[key]}
      on={(v) => edit({ ...d, terms: { ...t, [key]: v } })}
    />
  );
  const a = res?.active,
    b = res?.base;
  function table(rows: Metrics[], highlight = 1) {
    return (
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                "Programme",
                "Treaty cost",
                "Retained loss",
                "Profit",
                "99.5% VaR",
                "99.5% TVaR",
                "Shortfall",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className={i === highlight ? "highlight" : ""}>
                <td>{r.name}</td>
                {[r.price, r.loss, r.profit, r.var, r.tail].map((x, j) => (
                  <td key={j}>{fmt(x)}</td>
                ))}
                <td>{pct(r.ruin)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  const failure = error && (
    <div className="error" role="alert">
      <TriangleAlert size={17} />
      {error}
      <button onClick={() => warn("")}>
        <X />
      </button>
    </div>
  );
  const runBtn = (
    <button className="primary" disabled={!!busy} onClick={() => run(d)}>
      <Play size={15} fill="currentColor" />
      Run simulation
    </button>
  );
  const exportCase = () =>
    download(
      new Blob([JSON.stringify(c, null, 2)], { type: "application/json" }),
      "risk-project.json",
    );
  const desc =
    c.source === "Synthetic"
      ? "Synthetic property"
      : c.source === "Danish fire"
        ? "Danish fire losses"
        : "Uploaded claims";
  return (
    <div className={"app " + (closed ? "closed" : "")}>
      {!closed && <div className="veil" onClick={() => collapse(true)} />}
      <aside>
        <div className="brand">
          <svg viewBox="0 0 36 36" width="36">
            <path fill="#40dbb7" d="M18 1 35 10 18 19 1 10Z" />
            <path fill="#30b99e" d="m1 15 17 9 17-9v6l-17 9-17-9Z" />
            <path fill="#1e806f" d="m1 25 17 9 17-9v4l-17 9-17-9Z" />
          </svg>
          <div>
            Insurance Risk<small>Calculator</small>
          </div>
        </div>
        <nav>
          {[0, 1, 2, 3, 4, 5, 8, 9, 6, 10, 11, 7].map((i) => {
            const v = nav[i];
            const Icon = icons[i];
            return (
              <React.Fragment key={v}>
                {[0, 3, 6].includes(i) && (
                  <h5>
                    {i === 0 ? "Workspace" : i === 3 ? "Analysis" : "Resources"}
                  </h5>
                )}
                <button
                  className={page === i ? "selected" : ""}
                  onClick={() => navigate(i)}
                >
                  <Icon />
                  {v}
                  {i === 6 && saved.length > 0 && <small>{saved.length}</small>}
                </button>
              </React.Fragment>
            );
          })}
        </nav>
        <div className="bottom">
          <span className="status" />
          {busy || "Local workspace"}
          <small>v2.0</small>
        </div>
      </aside>
      <main>
        <header>
          <button
            aria-label="Toggle navigation"
            className="plain"
            onClick={() => collapse(!closed)}
          >
            <PanelLeft />
          </button>
          <span className="crumb">
            Workspace <ChevronRight />
          </span>
          <strong>{nav[page]}</strong>
          <div className="spacer" />
          <button
            aria-label="Toggle theme"
            title="Switch appearance"
            className="plain"
            onClick={() => theme(!light)}
          >
            {light ? <Moon /> : <Sun />}
          </button>
          <button
            className="plain"
            aria-label="Save scenario"
            title="Save scenario"
            disabled={!res || !!busy}
            onClick={() => {
              rename(desc + " " + (saved.length + 1));
              open("Save scenario");
            }}
          >
            <Bookmark />
            <span>Save scenario</span>
          </button>
          <button
            disabled={!res || !!busy}
            onClick={() => open("Export results")}
          >
            <Download />
            Export
          </button>
        </header>
        <article>
          <div className="pagehead">
            <div>
              <h1>{titles[page]}</h1>
              {page === 0 ? (
                <div className="summary">
                  <button className="link" onClick={() => navigate(1)}>
                    {desc}
                    <Settings2 size={14} />
                  </button>
                  <em />
                  {fmt(c.years, 0)} simulated years
                  <em />
                  {unit}
                </div>
              ) : (
                <p>{notes[page]}</p>
              )}
            </div>
            {page < 3 && runBtn}
          </div>
          {busy && (
            <div className="progress">
              <LoaderCircle />
              {busy}…
            </div>
          )}
          {!dialog && failure}
          {page === 0 && a && b && res && (
            <>
              <div className="cards">
                {[
                  [
                    "Retained loss",
                    money(a.loss),
                    ShieldCheck,
                    fmt(a.recovery) + " " + unit + " transferred",
                    "mint",
                  ],
                  [
                    "Treaty cost",
                    money(a.price),
                    Wallet,
                    fmt(c.loading, 1) + "% loading",
                    "violet",
                  ],
                  [
                    "Expected profit",
                    money(a.profit),
                    TrendingUp,
                    fmt(b.profit - a.profit) + " " + unit + " net cost",
                    "sky",
                  ],
                  [
                    "Shortfall probability",
                    pct(a.ruin),
                    Activity,
                    fmt(Math.abs(b.ruin - a.ruin), 3) + " pp vs no cover",
                    "gold",
                  ],
                ].map(([label, value, Icon, delta, color], i) => {
                  const Sym = Icon as typeof Activity;
                  return (
                    <section key={i}>
                      <div className="cardtop">
                        {String(label)}
                        <Sym className={String(color)} />
                      </div>
                      <b>{String(value)}</b>
                      <small
                        className={i === 3 && b.ruin > a.ruin ? "mint" : ""}
                      >
                        {i === 3 &&
                          (b.ruin >= a.ruin ? (
                            <ArrowDownRight />
                          ) : (
                            <ArrowUpRight />
                          ))}
                        {String(delta)}
                      </small>
                    </section>
                  );
                })}
              </div>
              <Status
                validation={res.validation}
                c={c}
                a={a}
                unit={unit}
                open={() => navigate(4)}
              />
              <div className="duo">
                <section className="plot">
                  <div className="row">
                    <h2>Annual loss distribution</h2>
                    <div className="tabs">
                      {["Density", "Cumulative"].map((l, i) => (
                        <button
                          key={l}
                          className={cdf === !!i ? "on" : ""}
                          onClick={() => toggle(!!i)}
                        >
                          {l}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="legend">
                    <i className="dot d1" />
                    Gross loss
                    <i className="dot d2" />
                    Retained loss
                  </div>
                  <Density
                    data={res.chart}
                    cumulative={cdf}
                    markers={[b[quantile], a[quantile]]}
                  />
                  <div className="confidence">
                    <small>Annual claims ({unit})</small>
                    <label>
                      VaR level
                      <select
                        aria-label="VaR level"
                        value={quantile}
                        onChange={(e) =>
                          setQuantile(e.target.value as typeof quantile)
                        }
                      >
                        <option value="var95">95%</option>
                        <option value="var99">99%</option>
                        <option value="var">99.5%</option>
                      </select>
                    </label>
                  </div>
                  <div className="statline">
                    <div>
                      Gross VaR · {confidence}
                      <strong>{money(b[quantile])}</strong>
                    </div>
                    <div>
                      Retained VaR · {confidence}
                      <strong>{money(a[quantile])}</strong>
                    </div>
                    <div>
                      Risk reduction
                      <strong className="mint">
                        {b[quantile]
                          ? fmt(100 * (1 - a[quantile] / b[quantile]), 1) + "%"
                          : "—"}
                      </strong>
                    </div>
                  </div>
                </section>
                <section className="cover">
                  <div className="row">
                    <h2>Reinsurance tower</h2>
                    <button className="link" onClick={() => navigate(2)}>
                      Edit <ArrowUpRight />
                    </button>
                  </div>
                  <p>Per claim after quota share · {unit}</p>
                  <Tower t={c.terms} />
                  <div className="row foot">
                    Quota share <strong>{c.terms.quota}%</strong>
                  </div>
                  <div className="row">
                    Annual stop loss
                    <strong>
                      {c.terms.limit
                        ? fmt(c.terms.limit) + " xs " + fmt(c.terms.stop)
                        : "Off"}
                    </strong>
                  </div>
                </section>
              </div>
              <section className="compare">
                <div className="row">
                  <h2>Programme comparison</h2>
                  <button className="link" onClick={() => navigate(4)}>
                    Optimise <ArrowRight />
                  </button>
                </div>
                {table([
                  { ...b, name: "No reinsurance" },
                  { ...a, name: "Current programme" },
                  ...res.comparisons,
                ])}
                <p>
                  Annual amounts in {unit}. Stop loss covers 40% of premium
                  above 80% of premium. “5 xs 2” pays up to 5 above 2.
                </p>
              </section>
              <section>
                <h2>Where the risk goes</h2>
                <p>
                  Of {money(b.loss)} in average annual claims, the insurer keeps{" "}
                  {money(a.loss)} and transfers {money(a.recovery)}. The
                  difference between the treaty price and expected recoveries
                  reduces annual profit by {money(b.profit - a.profit)}.
                </p>
                <div className="statline">
                  {res.layers.map((v, i) => (
                    <div key={i}>
                      {
                        [
                          "Quota share",
                          "Layer 1",
                          "Layer 2",
                          "Annual stop loss",
                        ][i]
                      }
                      <strong>{money(v)}</strong>
                    </div>
                  ))}
                </div>
              </section>
              <section>
                <h2>Simulation checks</h2>
                <p>
                  {fmt(res.count, 0)} claims · Seed {c.seed} · {c.family}{" "}
                  severity · {c.count_model} frequency
                </p>
                <div className="statline">
                  <div>
                    Analytical gross mean<strong>{money(res.expected)}</strong>
                  </div>
                  <div>
                    Simulated gross mean<strong>{money(b.loss)}</strong>
                  </div>
                  <div>
                    Mean standard error<strong>{fmt(b.se, 3)}</strong>
                  </div>
                  <div>
                    Shortfall · 95% interval
                    <strong>
                      {a.interval.map((v) => pct(Math.max(0, v))).join(" – ")}
                    </strong>
                  </div>
                </div>
              </section>
              <section className="printonly">
                <h2>Assumptions and limits</h2>
                <p>
                  Annual frequency {c.frequency} · Premium {c.premium} ·
                  Expenses {c.expense}% · Capital {c.capital} · Loading{" "}
                  {c.loading}% ·{" "}
                  {c.source === "Synthetic"
                    ? "Mean severity " + c.mean + " / CV " + c.cv
                    : "Observed severity resampled with replacement"}
                </p>
                <p>
                  Shortfall means negative year-end surplus. The model assumes
                  independent claims and prices cover at expected recovery plus
                  loading. This educational illustration excludes taxes,
                  commissions and settlement timing.
                </p>
              </section>
            </>
          )}
          {page === 1 && (
            <>
              <section>
                <h2>Claims source</h2>
                <div className="options">
                  {["Synthetic", "Danish fire", "Custom"].map((s, i) => (
                    <button
                      key={s}
                      className={s === d.source ? "on" : ""}
                      onClick={() =>
                        edit({
                          ...d,
                          source: s,
                          family: i ? "Empirical" : "Lognormal",
                          claims: [],
                          premium: i === 1 ? 170 : initial.premium,
                        })
                      }
                    >
                      {s}
                    </button>
                  ))}
                </div>
                {d.source === "Synthetic" ? (
                  <div className="fields">
                    <label>
                      Severity model
                      <select
                        value={d.family}
                        onChange={(e) => edit({ ...d, family: e.target.value })}
                      >
                        <option>Lognormal</option>
                        <option>Gamma</option>
                      </select>
                    </label>
                    {field("mean", "Mean claim (₹ Cr)")}
                    {field("cv", "Coefficient of variation")}
                  </div>
                ) : d.source === "Custom" ? (
                  <>
                    <p>
                      CSV or XLSX · First column “loss” · 20–20,000 positive
                      claims · 2 MB maximum. Enter all other amounts in matching
                      units.
                    </p>
                    <input
                      type="file"
                      accept=".csv,.xlsx"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file)
                          task("Checking claims", async () =>
                            edit({
                              ...d,
                              claims: await request("import", file),
                            }),
                          );
                      }}
                    />
                    <p>
                      {d.claims.length} losses loaded. Browser saves and JSON
                      files include these values.
                    </p>
                  </>
                ) : (
                  <p>
                    2,167 large Danish fire losses, 1980–90. We resample
                    recorded amounts in millions of DKK at 1985 prices.
                    Frequency and financial terms are illustrative.{" "}
                    <a
                      href="https://search.r-project.org/CRAN/refmans/evir/html/danish.html"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Source ↗
                    </a>
                  </p>
                )}
              </section>
              <section>
                <h2>Annual assumptions</h2>
                <p>
                  {d.source === "Synthetic"
                    ? "₹ crore"
                    : d.source === "Custom"
                      ? "Uploaded units"
                      : "DKK millions"}{" "}
                  · Review all amounts including treaty terms after changing
                  source.
                </p>
                <div className="fields">
                  <label>
                    Claim frequency
                    <select
                      value={d.count_model}
                      onChange={(e) =>
                        edit({ ...d, count_model: e.target.value })
                      }
                    >
                      <option>Poisson</option>
                      <option>Negative binomial</option>
                    </select>
                  </label>
                  {field("frequency", "Expected claims")}
                  {d.count_model === "Negative binomial" &&
                    field(
                      "dispersion",
                      "Dispersion (smaller = more variation)",
                    )}
                  {field("premium", "Written premium")}
                  {field("expense", "Expenses (% of premium)")}
                  {field("capital", "Opening capital")}
                  {field("loading", "Treaty loading (%)")}
                  {field("seed", "Random seed")}
                  <label>
                    Simulated years
                    <select
                      value={d.years}
                      onChange={(e) =>
                        edit({ ...d, years: Number(e.target.value) })
                      }
                    >
                      {[10000, 25000, 50000, 100000].map((n) => (
                        <option value={n} key={n}>
                          {fmt(n, 0)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </section>
              <button onClick={() => edit(initial)}>
                <RotateCcw />
                Reset inputs
              </button>
            </>
          )}
          {page === 2 && (
            <div className="duo">
              <div>
                <section className="trial">
                  <div className="row">
                    <h2>Live quote · {unit}</h2>
                    <span>
                      {d === c
                        ? "Active"
                        : invalid
                          ? "Check inputs"
                          : draft
                            ? "Preview only"
                            : "Updating…"}
                    </span>
                  </div>
                  <div className="statline" aria-live="polite">
                    <div>
                      Treaty cost
                      <strong>{draft ? fmt(draft.price) : "—"}</strong>
                    </div>
                    <div>
                      Expected profit
                      <strong>{draft ? fmt(draft.profit) : "—"}</strong>
                    </div>
                    <div>
                      Shortfall<strong>{draft ? pct(draft.ruin) : "—"}</strong>
                    </div>
                    <div>
                      99.5% TVaR<strong>{draft ? fmt(draft.tail) : "—"}</strong>
                    </div>
                  </div>
                </section>
                <section>
                  <h2>01 &nbsp; Proportional cover</h2>
                  <p>
                    A fixed percentage of every claim goes to the reinsurer.
                  </p>
                  <div className="fields">
                    {treaty("quota", "Quota share (%)")}
                    {field("loading", "Price loading (%)")}
                  </div>
                </section>
                <section>
                  <h2>02 &nbsp; Per-claim layers</h2>
                  <p>
                    Set both participation rates to zero to disable these
                    layers.
                  </p>
                  <div className="fields">
                    {treaty("attachment", "Attachment")}
                    {treaty("split", "Layer boundary")}
                    {treaty("ceiling", "Ceiling")}
                    {treaty("lower", "Layer 1 covered (%)")}
                    {treaty("upper", "Layer 2 covered (%)")}
                  </div>
                </section>
                <section>
                  <h2>03 &nbsp; Annual stop loss</h2>
                  <p>
                    Covers retained annual claims above the threshold. A zero
                    limit disables it.
                  </p>
                  <div className="fields">
                    {treaty("stop", "Threshold")}
                    {treaty("limit", "Annual limit")}
                  </div>
                </section>
              </div>
              <section>
                <h2>Treaty preview · {unit}</h2>
                <p>Drag a boundary or type an exact amount.</p>
                {t.attachment >= 0 &&
                t.attachment < t.split &&
                t.split < t.ceiling ? (
                  <Tower t={t} change={(terms) => edit({ ...d, terms })} />
                ) : (
                  <p>Check the order of the boundaries.</p>
                )}
                <button onClick={() => edit({ ...d, terms: initial.terms })}>
                  <RotateCcw />
                  Reset treaty
                </button>
                <Example t={t} unit={unit} />
              </section>
            </div>
          )}
          {page === 3 && fit && (
            <section>
              <h2>
                {desc} · {fmt(fit.size, 0)} losses
              </h2>
              <p>
                {c.source === "Synthetic"
                  ? "Diagnostic sample from the chosen distribution."
                  : "Observed sample. Simulation uses empirical resampling, preserving the observed range."}
              </p>
              <div className="statline">
                <div>
                  Mean<strong>{money(fit.mean)}</strong>
                </div>
                <div>
                  99th percentile<strong>{money(fit.p99)}</strong>
                </div>
                <div>
                  Maximum<strong>{money(fit.max)}</strong>
                </div>
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Distribution",
                        "Shape",
                        "Scale",
                        "AIC",
                        "BIC",
                        "KS distance",
                      ].map((k) => (
                        <th key={k}>{k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {fit.fits.map((f, i) => (
                      <tr className={i === 0 ? "highlight" : ""} key={i}>
                        <td>{f.name}</td>
                        {[f.shape, f.scale, f.aic, f.bic, f.ks].map((v, j) => (
                          <td key={j}>{fmt(v, 3)}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p>
                Location fixed at zero. Lower AIC indicates stronger relative
                fit among these models. KS is descriptive. Large-loss selection
                can distort the ranking. Fits do not change the simulation.
              </p>
            </section>
          )}
          {page === 4 && (
            <>
              <Search
                unit={unit}
                d={d}
                edit={edit}
                busy={busy}
                search={() =>
                  task("Searching programmes", async () => {
                    const rows = await request("optimise", d);
                    choices(rows);
                    apply(d);
                  })
                }
              />
              {(!grid || d !== c) && a && (
                <section>
                  <h2>Current programme · {unit}</h2>
                  <div className="statline">
                    <div>
                      Cost<strong>{fmt(a.price)}</strong>
                    </div>
                    <div>
                      Expected profit<strong>{fmt(a.profit)}</strong>
                    </div>
                    <div>
                      Shortfall<strong>{pct(a.ruin)}</strong>
                    </div>
                    <div>
                      99.5% TVaR<strong>{fmt(a.tail)}</strong>
                    </div>
                  </div>
                  <p>
                    Search compares your current cover with quota shares and
                    per-claim layers. TVaR is the average loss in the worst 0.5%
                    of simulated years. The optional upper bound screen allows
                    for sampling uncertainty when checking shortfall.
                  </p>
                </section>
              )}
              {grid && d === c && (
                <Optim
                  key={JSON.stringify([c.budget, c.tolerance])}
                  unit={unit}
                  current={res!.active}
                  rows={grid}
                  c={c}
                  select={(terms) => run({ ...c, terms })}
                />
              )}
            </>
          )}
          {page === 5 && stress && (
            <section>
              <h2>Scenario comparison · {unit}</h2>
              {table(stress, 0)}
              <p>
                The base quote stays fixed unless the pricing shock applies.
                Default reduces actual recoveries. All shocks combine
                multiplicatively where applicable.
              </p>
              <h2>Probability of capital shortfall</h2>
              {stress.map((s) => (
                <div className="bar" key={s.name}>
                  {s.name}
                  <div>
                    <i
                      style={{
                        width:
                          (s.ruin /
                            Math.max(...stress.map((v) => v.ruin), 0.001)) *
                            100 +
                          "%",
                      }}
                    />
                  </div>
                  {pct(s.ruin)}
                </div>
              ))}
            </section>
          )}
          {page === 5 && stress && <Sensitivity c={c} />}
          {page === 8 && <Research c={c} unit={unit} />}
          {page === 9 && <Capital c={c} unit={unit} />}
          {page === 10 && a && b && (
            <Brief validation={res!.validation} c={c} a={a} b={b} unit={unit} />
          )}
          {page === 11 && <Start go={navigate} />}
          {page === 6 && (
            <>
              <section>
                <h2>Project files</h2>
                <p>
                  Load a JSON project or download your active simulation inputs.
                  Data stays on this computer when running locally.
                </p>
                <div className="actions">
                  <label className="button">
                    <FolderOpen />
                    Open JSON
                    <input
                      hidden
                      type="file"
                      accept=".json"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (file)
                          try {
                            if (file.size > 2000000) throw Error();
                            const parsed = JSON.parse(await file.text());
                            if (!parsed.terms || !parsed.source) throw Error();
                            await run(await request("validate", parsed));
                          } catch (e) {
                            warn(
                              "Invalid project file. " + (e as Error).message,
                            );
                          }
                      }}
                    />
                  </label>
                  <button onClick={exportCase}>
                    <Download />
                    Download JSON
                  </button>
                </div>
              </section>
              {a && saved.some((s) => compatible(s.c, c)) && (
                <section>
                  <h2>Same portfolio · {unit}</h2>
                  <p>
                    These runs use the same exposure, financial assumptions,
                    simulation size and seed. Only cover and search settings may
                    differ.
                  </p>
                  {table(
                    [
                      { ...a, name: "Active" },
                      ...saved
                        .filter((s) => compatible(s.c, c))
                        .map((s) => ({ ...s.m, name: s.name })),
                    ],
                    0,
                  )}
                </section>
              )}
              {saved.map((s, i) => (
                <section key={i}>
                  <div className="row">
                    <h2>{s.name}</h2>
                    <button onClick={() => run({ ...initial, ...s.c })}>
                      Open <ArrowRight />
                    </button>
                  </div>
                  <p>
                    {s.c.source} · {s.c.years} years · {pct(s.m.ruin)} shortfall
                    probability
                  </p>
                  <button
                    onClick={() => store(saved.filter((_, j) => j !== i))}
                  >
                    Remove
                  </button>
                </section>
              ))}
            </>
          )}
          {page === 7 && <Guide />}
        </article>
      </main>
      {dialog && (
        <div className="overlay" onClick={() => open("")}>
          <section
            role="dialog"
            aria-label={dialog}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="row">
              <h2>{dialog}</h2>
              <button className="plain" onClick={() => open("")}>
                <X />
              </button>
            </div>
            {failure}
            {dialog === "Save scenario" && a ? (
              <>
                <label>
                  Scenario name
                  <input
                    autoFocus
                    value={name}
                    maxLength={65}
                    onChange={(e) => rename(e.target.value)}
                  />
                </label>
                <p>Stored in this browser, including custom losses.</p>
                <button
                  className="primary"
                  disabled={!name.trim()}
                  onClick={() => store([{ name, c, m: a }, ...saved])}
                >
                  <Check />
                  Save locally
                </button>
              </>
            ) : (
              <>
                <p>Export the last completed simulation.</p>
                <button
                  disabled={!!busy}
                  onClick={() =>
                    task("Preparing workbook", async () => {
                      download(await request("excel", c), "risk-analysis.xlsx");
                      open("");
                    })
                  }
                >
                  <FileSpreadsheet />
                  {busy || "Excel workbook"}
                </button>
                <button
                  onClick={() => {
                    navigate(0);
                    setTimeout(() => window.print(), 200);
                  }}
                >
                  <Printer />
                  Print overview / PDF
                </button>
                <button onClick={exportCase}>
                  <Download />
                  Project JSON
                </button>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function Guide() {
  return (
    <>
      {[
        [
          "01   Generate annual claims",
          "Each independent year uses a Poisson or negative binomial count. Negative binomial variance equals the mean plus the squared mean divided by dispersion. Synthetic sizes use a lognormal or gamma distribution. Historical and uploaded sizes are sampled with replacement. No inflation trend, catastrophe clustering or future loss beyond the sample maximum is built into empirical mode.",
        ],
        [
          "02   Transfer risk",
          "Quota share applies first. Each layer pays its share of the part of each remaining loss between its attachment and ceiling. Annual stop loss applies last. Recoveries equal gross less retained claims.",
        ],
        [
          "03   Price cover",
          "Treaty price equals average recoveries times one plus the loading. Underwriting profit equals premium less expenses, treaty price and retained losses. This is an illustrative pricing rule, not a market quote.",
        ],
        [
          "04   Read the charts",
          "Density shows smoothed percentages of simulated years per equal-width bin through 103% of the gross 99.9th percentile. Cumulative shows the running sum. Risk metrics use all years. VaR is the 99.5th percentile. TVaR averages the worst 0.5% of annual losses.",
        ],
        [
          "05   Interpret the risk",
          "Shortfall means opening capital plus annual profit falls below zero. The Wilson interval measures Monte Carlo uncertainty for that event at a fixed quote. It excludes model and pricing uncertainty. It cannot measure intrayear ruin or regulatory solvency.",
        ],
        [
          "06   Compare programmes",
          "All candidates share the same simulated losses. Choose the highest profit, lowest TVaR or lowest shortfall within the budget and risk limits. Optionally screen on the upper end of a 95% Wilson interval. The plotted frontier compares profit and assessed shortfall within budget. The optional differential evolution search screens up to six further candidates on a pilot and rescores them on all years. Validation uses seed + 1.",
        ],
        [
          "07   Use responsibly",
          "Educational research model. Confirm exposure units, independence assumptions and treaty wording before interpreting the results. No commissions, tax, settlement timing or reinstatement terms are included.",
        ],
      ].map(([title, copy]) => (
        <section key={title}>
          <h2>{title}</h2>
          <p>{copy}</p>
        </section>
      ))}
    </>
  );
}
const root = createRoot(document.getElementById("root")!);
request("default")
  .then((c) => root.render(<App initial={c} />))
  .catch(() =>
    root.render(
      <section>Start the Python API and reload the calculator.</section>,
    ),
  );
