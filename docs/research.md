# When a better quote misses the risk limit

## Decision and evidence

A simulated property insurer has ₹30 crore of capital, a ₹19 crore reinsurance budget and a 1% annual shortfall limit. The current two-layer programme protects the insurer against the middle of the claim size distribution. It costs ₹20.26 crore. The initial grid found a cheaper per-claim layer that passed a second simulation. Expanding the search improved the in-sample profit and produced a candidate whose validation estimate exceeded the limit.

The defensible conclusion is to retain the original grid candidate for further pricing discussions and investigate the refined candidate with more independent runs. The apparent improvement is small enough that model uncertainty and market pricing could change the decision.

| Annual cover | Price | Expected profit | Search shortfall | Fresh shortfall |
|---|---:|---:|---:|---:|
| Current layers | 20.26 | 10.27 | 0.530% | 0.604% |
| Initial grid winner | 4.76 | 12.85 | 0.704% | 0.854% |
| Refined search winner | 1.50 | 13.39 | 0.904% | 1.080% |

Amounts are ₹ crore. These are seeded model outputs, not commercial quotes. Use the default 50,000 simulated years, seed 42, and profit objective. Run the default search first. Repeat with only **Refine with differential evolution** enabled. The grid candidate covers ₹8 crore above ₹6.4 crore per remaining claim. The refined candidate transfers roughly 0.65% of every claim, then covers ₹16.50 crore above ₹15.53 crore after quota share.

### Why the independent check matters

The selector rewards programmes that are cheap while just fitting the estimated constraint. Sampling error influences candidate selection. A second draw at fixed prices avoids evaluating the decision entirely on its own training data. The refined programme's fresh estimate has a 95% Wilson interval of 0.993–1.174%. The point estimate exceeds the limit, while the interval includes it. This is a reason to investigate uncertainty rather than claim a definitive violation.

The same seed 43 is reused for comparisons so the random losses match. After viewing this result and changing the search, that validation run is no longer an untouched final test. A real decision would pre-specify another evaluation sample and examine multiple models before committing.

## Model and diagnostics

Annual counts default to Poisson with mean 35. The alternative negative binomial parameterisation uses shape k and success probability k/(k + μ). Variance is μ + μ²/k. Lower k means greater annual fluctuations. Conditional on the count, sizes are independent lognormal with arithmetic mean 1.6 and coefficient of variation 1.5, gamma with matched moments, or empirical with replacement.

For a quota share q and a layer covering fraction p between a and b, the expected annual layer payment before aggregate cover is

    μ p ∫[a,b] P((1 − q) X > x) dx

The research screen integrates this expression for parametric models. For empirical data it averages the payment on each individual loss. Under the default assumptions the expected annual recovery is 16.8693 including quota share. The simulation gives 16.8842 with standard error 0.0388. Their difference is about 0.38 standard errors. That verifies the payment implementation under these assumptions. It cannot establish the realism of the loss model.

The research screen also compares sample and fitted quantiles and probabilities. The simulator uses the chosen severity law regardless of the fit ranking. Four hundred nonparametric bootstrap resamples estimate percentile intervals for the arithmetic mean and 99th percentile. These intervals measure sensitivity to the sample of severities. They exclude frequency, portfolio growth and model-form error.

## Historical replay

We verified all 2,167 claim sizes in the [Rdatasets CSV](https://vincentarelbundock.github.io/Rdatasets/csv/evir/danish.csv) against the ordered [original evir dataset](https://github.com/cran/evir/blob/master/data/danish.rda) with recorded dates. The optional R verification script checks row equality, chronological ordering and year counts. The Python runtime uses those counts and the checksum-verified CSV. See the [data documentation](https://search.r-project.org/CRAN/refmans/evir/html/danish.html).

The data represent large claims only. For this separate replay the numerical cover thresholds are denominated in millions of 1985 DKK. We apply constant terms to each year. For each test year from 1983 to 1990, forecast retained losses using either the mean of all prior years starting in 1980 or the latest three completed years. No current-year claim enters its own forecast.

| Forecast | Mean absolute error, DKK million |
|---|---:|
| All previous years | 106.70 |
| Previous three years | 104.23 |

The trailing average was slightly closer on these eight observations. One unusually large year can easily change this ranking. This tests two annual forecasting benchmarks. It does not validate the reinsurance optimiser or identify the optimal contract for a Danish insurer.

### Tail sensitivity

Fit a generalised Pareto distribution to positive excesses above each empirical threshold, fixing location at zero. Convert the 0.1% unconditional exceedance probability into a conditional probability using the observed proportion over threshold. The extrapolated 99.9th percentile varies substantially.

| Threshold | Exceedances | Shape | Estimated 99.9th percentile, DKK million |
|---|---:|---:|---:|
| 85th | 325 | 0.688 | 135.88 |
| 90th | 217 | 0.584 | 111.40 |
| 95th | 109 | 0.492 | 93.99 |

A higher threshold reduces sample size. These estimates are sensitivity diagnostics and should not be interpreted as three independent forecasts. The empirical simulation cannot generate a single loss beyond the observed maximum.

## Optimisation and reverse stress testing

The default grid, fixed pricing and constraint checks are described in the [README](../README.md). The optional differential evolution search tunes quota share from 0–75%, attachment from zero to 12 mean severities and width from 0.1% to 100% of that upper bound. The monetary bound is capped at 50,000. It uses up to 12 generations and 15 population members. A common pilot of 1,000–5,000 years limits computation. The score penalises excess cost relative to expected gross losses and excess risk relative to the larger of one percentage point and the specified risk limit. At most six pilot finalists enter the full comparison. Hard constraints are rechecked on all years and the pilot ranking is discarded.

Under the base quote the model breaches the 1% point-estimate shortfall limit at approximately 11.6% severity inflation. The app fixes the underlying claim sample and searches between scale 1 and 4 using bisection. The response is a step function of the simulated sample. The result is an approximate trigger for monitoring, not a precise forecast.

## Catastrophe and capital paths

The separate capital experiment simulates 20,000 paths over 2–30 years. Annual ordinary losses are sampled from the paired gross and retained one-year simulation. The additional catastrophe process has independent Poisson frequency and lognormal event loss with log standard deviation 1. The event treaty has a per-event limit and annual capacity of one limit plus the number of reinstatements. Its base price comes from 100,000 separate simulated years. Reinstatement charges are proportional to restored limit, capped by the number of reinstatements. Premium income follows the growth assumption. Losses, attachment points, limits and treaty charges move together with inflation. Only positive opening balances earn interest.

At the default ten-year assumptions the estimated probability of at least one negative year-end surplus is 21.575% without reinsurance, 20.835% with the existing ordinary treaty and 15.265% with both ordinary and catastrophe protection. These paths include a new exposure absent from the one-year calculator, so year-one rates need not match the dashboard. Operations continue after a shortfall for the surplus percentiles. There is no recovery process or within-year insolvency calculation.

## Limits and next evidence

The central limitation is pricing. A uniform expected-value loading can make very remote layers look cheap. Compare results with actual market quotes before relying on an ordering. Additional needs include policy exposure data, event identifiers, catastrophe dependence, coverage wording, capital costs, reinsurance credit quality and a broader validation period. RAROC uses retained VaR less mean as a simple capital proxy. It is not statutory capital.
