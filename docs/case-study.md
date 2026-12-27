# How much cover can the portfolio afford?

## Synthetic property portfolio

Run the default simulation with seed 42 for 50,000 years. Frequency averages 35 claims per year. Lognormal severity has mean ₹1.6 crore and coefficient of variation 1.5. Premium is ₹82 crore, expenses are 15%, capital is ₹30 crore and treaty loading is 20%. The analytical average annual loss is 35 × 1.6 = ₹56 crore. Simulation gives ₹56.06 crore.

| Programme | Cost (₹ Cr) | Profit (₹ Cr) | 99.5% loss VaR (₹ Cr) | Capital shortfall |
|---|---:|---:|---:|---:|
| No cover | 0.00 | 13.64 | 115.10 | 1.734% |
| Default layers | 20.26 | 10.27 | 79.91 | 0.530% |
| Best feasible grid point | 4.76 | 12.85 | 99.00 | 0.704% |

The default layers cover 100% between 2 and 6 and 80% between 6 and 12. This brings shortfall below 1% but exceeds a ₹19 crore budget. The highest-profit feasible grid point covers ₹8 crore above ₹6.4 crore per claim. At the original price and seed 43, its shortfall estimate was 0.854% with a 95% Wilson interval of approximately 0.777–0.939%. The price is an illustrative expected-value calculation. The interval only reflects simulated year variation.

## What changes if management wants less tail risk?

Return to the original synthetic portfolio. Keep the ₹19 crore budget and 1% limit. Select **Lowest 99.5% TVaR**, enable the additional annual covers and use the upper 95% shortfall bound. This changes both the objective and the available contracts. The comparison illustrates two decisions, rather than isolating the effect of the objective alone.

Of the 73 tested configurations, the selected annual treaty attaches at ₹44.8 crore and covers the next ₹112 crore. The price is ₹15.85 crore. Expected profit is ₹11.00 crore and the average retained loss in the worst 0.5% of years is ₹46.88 crore. The original profit-maximising selection in the smaller search earned ₹12.85 crore with TVaR of ₹114.76 crore.

The validation shortfall frequency of 0.008% is only four observations out of 50,000. Treat that estimate cautiously. A flat expected-value loading can make tail protection appear unusually affordable. Real quotes, dependence and cat exposure could change the ranking substantially.

## Historical large losses

From a fresh page choose Portfolio → Danish fire and run the simulation. The application switches premium to 170. Keep the remaining defaults in millions of 1985 DKK. This is a hypothetical large-loss portfolio drawing from Copenhagen Re data, with assumed frequency and financial inputs.

| Programme | Cost | Expected profit | 99.5% loss VaR | Capital shortfall |
|---|---:|---:|---:|---:|
| No cover | 0.00 | 26.47 | 387.50 | 8.700% |
| Default layers | 43.27 | 19.26 | 335.93 | 6.724% |

The tested grid has **no feasible programme** under the same numerical budget of 19 and shortfall ceiling of 1%. Even with the default cover, losses above 12 stay with the insurer. A larger limit, more capital or a different budget merits investigation. This result does not rule out other structures.

Only severity is historical. The CSV has no exposure counts, event IDs or complete set of small claims. Empirical sampling cannot generate a larger individual loss than the observed maximum. The 1980–90 sample should not be presented as a modern quote. See the [data sources and methodology](../README.md).
