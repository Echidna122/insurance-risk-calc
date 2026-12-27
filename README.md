# Insurance Risk Calculator

How much of a large loss should an insurer keep? Compare the cost of buying cover with the reduction in extreme annual losses and the probability of exhausting capital.

![Risk overview with the default synthetic property portfolio](docs/overview.png)

**Version 2** adds independent validation on every run, live treaty quotes, selectable VaR markers, a numerical search, a research lab and multi-year catastrophe analysis. No account or database is required.

[Research note](docs/research.md) · [Worked case](docs/case-study.md)

## Run locally

On Windows with Python 3.12 and Node.js 20 or 22, double-click **start.cmd**. The first run needs internet for packages and the optional Danish fire sample. Open http://127.0.0.1:8100 in a browser. Stop the server with Ctrl+C. Run `npm ci` and `npm run build` after frontend source changes.

Manual setup from the repository root in PowerShell follows. Use CPython rather than the MSYS2 interpreter.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python fetch_data.py
npm ci
npm run build
.\.venv\Scripts\python -m pytest -q
.\.venv\Scripts\python -m uvicorn backend.main:app --port 8100
```

On macOS or Linux use `python3.12` and `.venv/bin/python`. For React hot reload, run `npm run dev` in another terminal. The development server proxies API requests to port 8100. Open /docs on the API server for its interactive schema. Python dependencies in requirements.txt are the tested versions.

Open http://127.0.0.1:8100/#tour to start with the guided introduction. The sun and moon buttons change appearance. Your browser remembers that setting.

## Three-minute walkthrough

1. **Overview** opens a synthetic property case in ₹ crore. Switch the chart to cumulative and compare gross with retained VaR. Save this baseline.
2. **Treaty builder** lets you drag a boundary or type exact amounts. Try a quota share of 25% and run the simulation. A new quote uses the same gross claims when the seed and portfolio are unchanged.
3. **Optimisation** searches for the highest expected profit with treaty cost at most ₹19 crore and a maximum 1% annual shortfall by default. Inspect points, check the independent result, then apply an alternative.
4. **Stress tests** shows how that programme performs if severity, frequency, pricing or recoveries deteriorate.
5. **Portfolio** switches to Danish fire or your own data. Set the annual exposure, capital and all financial assumptions in the new units. See the [worked study](docs/case-study.md).
6. **Export** downloads a workbook with programme comparisons, stress results and a formula check on the first 10,000 annual allocations. Print the overview to PDF or save inputs as JSON. The last completed calculation is used. Navigating away from a form discards unapplied edits.

## Testing the model

**Research lab** compares simulation with an independent expected-recovery calculation. It shows bootstrap intervals, Q–Q and P–P diagnostics, generalised Pareto fits and an eight-year historical replay. Run `Rscript --vanilla scripts/check_dates.R` after downloading the CSV to reproduce the calendar checks against the [original dated evir data](https://github.com/cran/evir/blob/master/data/danish.rda). R is optional. The app uses verified year counts with the ordered CSV.

![Research diagnostics](docs/research.png)

**Stress tests** displays a 35-cell heatmap and a reverse test that locates the first severity multiplier breaching the point-estimate shortfall limit. **Capital paths** adds an independent catastrophe process with event limits and paid reinstatements. It resamples paired annual outcomes over 20,000 paths and tracks any negative year-end capital balance. The catastrophe inputs are local to that page, separate from ordinary case exports and browser saves.

![Multi-year paths](docs/capital.png)

**Decision note** produces a printable summary with an independent shortfall estimate. In Excel, Claims rebuilds the first 20 years of payments from individual losses and editable treaty assumptions. Audit compares these with the frozen Python run. Change a treaty percentage on Assumptions to see the difference. Comparison and Reconciliation remain snapshots of the original run. Other simulation inputs require a new run in the app.

## Reading the optimisation results

![Optimisation with the initial synthetic portfolio](docs/optimisation.png)

Choose highest expected profit, lowest tail loss (TVaR) or lowest shortfall. The optional annual stop loss search adds up to 20 standalone contracts. Thresholds are 0.8, 1, 1.25, 1.5 and 2 times expected annual loss, each crossed with four limits of 0.25, 0.5, 1 and 2 times expected annual loss. The default grid is unchanged. Optional SciPy differential evolution searches continuous attachment, width and quota share on a pilot. Up to six finalists are scored on the full sample. A separate seed checks the winner and the dashboard preserves the check when you apply a selection. See the research note for the example that fails validation. The strict screen compares the upper end of the two-sided 95% Wilson interval with the risk limit. This accounts for some simulation error and cannot eliminate model or selection uncertainty.

The chart connects affordable points where no other affordable programme has at least as much profit and as little assessed shortfall with one strict improvement. It describes the profit vs shortfall trade-off even when the search objective is TVaR. The connecting lines are guides, not additional contracts. Select any row to see why it passed or failed. Search CSV includes all candidates, with validation columns populated only for the selected feasible winner.

At validation, the current and selected cover are repriced **only on the search sample**. Fixed prices then apply to the same independent set of annual losses. The paired profit difference equals the change in recoveries less the price difference. Its approximate interval is the mean plus or minus 1.96 sample standard errors. It is conditional on these prices and the chosen loss model.

In Treaty builder, try a claim of 10 under the initial cover. Layer 1 pays 4 and layer 2 pays 3.2. The insurer keeps 2.8 before any annual protection. Saved scenarios are compared only when model inputs, data, year count and seed match.

## Data and privacy

- Synthetic severity uses a lognormal or gamma model. The two inputs are arithmetic mean and coefficient of variation.
- [Copenhagen Re fire losses](https://search.r-project.org/CRAN/refmans/evir/html/danish.html) come from the [Rdatasets mirror](https://vincentarelbundock.github.io/Rdatasets/csv/evir/danish.csv). The importer checks SHA-256. The downloaded dataset is excluded from Git. The CSV contains 2,167 sizes without dates. [Units and threshold](https://www.evanlray.com/stat343_s2020/materials/20200221_more_bayes_practice/20200221_more_bayes_practice.pdf) are millions of 1985 DKK and a DKK 1 million threshold.
- Custom CSV or XLSX files need a first column headed **loss**, one positive numeric severity per row in a consistent unit, 20–20,000 rows, at least three distinct sizes, maximum value 100,000 and file size up to 2 MB. See [example.csv](data/example.csv). Only the first worksheet is used.
- Files are sent to the local API and processed in memory. No database. Local browser saves and exported JSON **include custom claim amounts**. Use anonymised data and trusted input files. Keep the service bound to localhost. There is no authentication, public hosting protection or background queue.

## Model

For each independent year draw a Poisson or negative binomial count, then independent severities. Empirical mode resamples sizes with replacement. Distribution fit ranks lognormal, gamma, Weibull and Lomax fits at zero location by AIC. BIC and KS distance are descriptive. Fitting does not modify the generator.

For gross loss x, quota q, remaining loss r = x(1−q), attachment a, boundary b and ceiling h, the reinsurer pays

```
qx + lower × min(max(r − a, 0), b − a)
   + upper × min(max(r − b, 0), h − b)
```

Shares are fractions. Annual stop loss applies to the sum of retained losses after those payments. Price is mean ceded loss × (1 + loading). Annual profit equals premium after expenses less price and retained losses. Shortfall means opening capital plus profit falls below zero. TVaR is the mean of the largest 0.5% of annual losses. The chart alone clips the far tail and smooths bin percentages. All metrics use the full sample.

The search includes the current treaty, standalone quota shares (0, 15, 30, 50%) and those shares combined with full per-claim cover attaching at 0.5, 1, 2 or 4 times mean severity with limits of 2, 5 or 12 times the mean. Terms outside supported bounds are omitted. The same claims are reused for fair comparisons. For the default objective, lower TVaR breaks profit ties. Validation holds the price fixed and changes the seed by one. The search cannot guarantee a global optimum. Shortfall is a sample estimate, not a binding solvency guarantee.

Runs allow 10,000–100,000 years and at most six million expected base claims. The annual pricing model excludes commission, tax, time value, dependence, event aggregation, exposure trends and reinstatements. The capital experiment separately models investment return, inflation, event cover and reinstatements. The price formula ignores market capacity and risk load variation. Use it to study model sensitivity.

## Engineering

React, TypeScript and Vite serve the interface. SVG and CSS render the interactive charts. FastAPI runs NumPy and SciPy calculations. XlsxWriter and openpyxl handle spreadsheets. Tests cover payment ordering, boundaries, accounting, reproducibility, analytical moments, infeasible constraints, empirical sampling, imports, exports and API responses. The GitHub Actions workflow runs pytest and a production frontend build.
