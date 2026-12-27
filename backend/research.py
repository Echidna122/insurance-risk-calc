"""Independent checks, dated loss replay and capital experiments."""

import numpy as np
from scipy import stats, integrate
from . import model as m

# Ordered year sizes reproduced by scripts/check_dates.R, not inferred from row counts.
YEAR_SIZES = [166, 170, 181, 153, 163, 207, 238, 226, 210, 235, 218]


def backtest(t):
    if not m.DATA.exists():
        return []
    x = m.sample(m.Case(source="Danish fire", family="Empirical"))
    if len(x) != sum(YEAR_SIZES):
        raise ValueError("Danish sample length changed")
    g = np.array([a.sum() for a in np.split(x, np.cumsum(YEAR_SIZES)[:-1])])
    idx = np.repeat(np.arange(len(g)), YEAR_SIZES)
    net = g - m.recover((idx, x, g), t)
    rows = []
    for i in range(3, len(g)):
        rows.append(
            dict(
                year=1980 + i,
                count=YEAR_SIZES[i],
                gross=g[i],
                actual=net[i],
                prior=net[:i].mean(),
                recent=net[i - 3 : i].mean(),
            )
        )
    return rows


def analytical(c):
    d = m.sample(c)
    t = c.terms
    q = t.quota / 100

    def layer(a, b, part):
        if part == 0 or q == 1:
            return 0.0
        if isinstance(d, np.ndarray):
            value = np.clip(d * (1 - q) - a, 0, b - a).mean()
        else:
            # Integral of the survival function, scaled to a dimensionless domain.
            mean = d.mean()
            lo, hi = np.log1p(np.array([a, b]) / ((1 - q) * mean))
            value = (
                mean
                * (1 - q)
                * integrate.quad(
                    lambda z: np.exp(z) * d.sf(mean * np.expm1(z)), lo, hi, epsabs=1e-10
                )[0]
            )
        return value * part / 100

    return c.frequency * (
        q * d.mean()
        + layer(t.attachment, t.split, t.lower)
        + layer(t.split, t.ceiling, t.upper)
    )


def research(c):
    d = m.sample(c)
    x = d if isinstance(d, np.ndarray) else d.rvs(size=3000, random_state=c.seed)
    rng = np.random.default_rng(c.seed + 2)
    boots = np.array(
        [
            [z.mean(), np.quantile(z, 0.99)]
            for z in (rng.choice(x, len(x)) for _ in range(400))
        ]
    )
    prob = np.linspace(0.01, 0.99, 99)
    observed = np.quantile(x, prob)
    diagnostics = []
    for f in m.fit(c)["fits"]:
        fitted = getattr(stats, f["name"])(f["shape"], scale=f["scale"])
        predicted = fitted.ppf(prob)
        if np.isfinite(predicted).all():
            diagnostics.append(
                dict(
                    name=f["name"],
                    qq=predicted.tolist(),
                    pp=fitted.cdf(observed).tolist(),
                )
            )
    tails = []
    for p in (0.85, 0.9, 0.95):
        threshold = np.quantile(x, p)
        z = x[x > threshold] - threshold
        if len(z) < 25 or len(np.unique(z)) < 3:
            continue
        shape, _, scale = stats.genpareto.fit(z, floc=0)
        q = threshold + stats.genpareto.ppf(
            1 - 0.001 * len(x) / len(z), shape, scale=scale
        )
        if np.isfinite(q):
            tails.append(
                dict(
                    p=int(100 * p),
                    threshold=threshold,
                    n=len(z),
                    shape=shape,
                    scale=scale,
                    q=q,
                )
            )
    sim = m.simulate(c)
    paid = m.recover(sim, c.terms.model_copy(update={"limit": 0}))
    return dict(
        size=len(x),
        hist=backtest(c.terms),
        analytic=analytical(c),
        estimated=paid.mean(),
        se=paid.std() / np.sqrt(c.years),
        mean=x.mean(),
        p99=np.quantile(x, 0.99),
        ci=np.quantile(boots, [0.025, 0.975], axis=0).T.tolist(),
        obs=observed.tolist(),
        diagnostics=diagnostics,
        tails=tails,
    )


def sensitivity(c):
    base = m.simulate(c)
    price = m.recover(base, c.terms).mean() * (1 + c.loading / 100)

    def check(sim, factor):
        i, x, g = sim
        shocked = (i, x * factor, g * factor)
        net = shocked[2] - m.recover(shocked, c.terms)
        return (
            100 * (net > c.capital + c.premium * (1 - c.expense / 100) - price).mean()
        )

    # Same sample for each severity column and the reverse test at base frequency.
    factors = [0.8, 0.9, 1, 1.1, 1.2, 1.35, 1.5]
    frequencies = [0.8, 0.9, 1, 1.1, 1.2]
    cells = []
    for f in frequencies:
        sim = base if f == 1 else m.simulate(c, frequency=f)
        cells.append([check(sim, k) for k in factors])
    low, high = 1.0, 4.0
    if cells[2][2] > c.tolerance:
        high = 1.0
    elif check(base, high) <= c.tolerance:
        high = None
    else:
        for _ in range(13):
            mid = (low + high) / 2
            if check(base, mid) > c.tolerance:
                high = mid
            else:
                low = mid
    return dict(factors=factors, frequencies=frequencies, cells=cells, breach=high)


class Horizon(m.Case):
    horizon: int = m.Field(10, ge=2, le=30)
    growth: float = m.Field(3, ge=-10, le=25)
    inflation: float = m.Field(4, ge=-10, le=25)
    interest: float = m.Field(3, ge=-10, le=25)
    event_rate: float = m.Field(0.1, ge=0, le=4)
    event_mean: float = m.Field(40, gt=0, le=1e6)
    event_attach: float = m.Field(10, ge=0, le=1e6)
    event_limit: float = m.Field(30, ge=0, le=1e6)
    reinstatements: int = m.Field(1, ge=0, le=5)
    rate: float = m.Field(50, ge=0, le=200)


def event_payments(losses, c):
    payouts = np.maximum(losses - c.event_attach, 0).clip(max=c.event_limit)
    return payouts


def capital(c):
    sim = m.simulate(c)
    g = sim[2]
    retained = g - m.recover(sim, c.terms)
    price = (g - retained).mean() * (1 + c.loading / 100)
    n = 20000
    rng = np.random.default_rng(c.seed + 3)

    # Separate catastrophe book. Price from a fixed independent set of annual events.
    def events(n, rng):
        idx = np.repeat(np.arange(n), rng.poisson(c.event_rate, n))
        loss = rng.lognormal(np.log(c.event_mean) - 0.5, 1.0, len(idx))
        total = np.bincount(idx, loss, minlength=n).astype(float)
        paid = np.bincount(idx, event_payments(loss, c), minlength=n).astype(float)
        paid = np.minimum(paid, c.event_limit * (1 + c.reinstatements))
        return total, paid

    catquote = events(100000, np.random.default_rng(c.seed + 4))[1].mean() * (
        1 + c.loading / 100
    )
    surplus = np.full((3, n), c.capital, dtype=float)
    failed = np.zeros_like(surplus, dtype=bool)
    rows = []
    extra = 0
    for k in range(c.horizon):
        choice = rng.integers(0, c.years, n)
        revenue = c.premium * (1 - c.expense / 100) * (1 + c.growth / 100) ** k
        scale = (1 + c.inflation / 100) ** k
        cat, paid = events(n, rng)
        renew = (
            catquote
            * c.rate
            / 100
            * np.minimum(paid / (c.event_limit or 1), c.reinstatements)
        )
        extra += renew.mean()
        costs = (
            np.stack(
                [
                    g[choice] + cat,
                    retained[choice] + price + cat,
                    retained[choice] + price + cat - paid + catquote + renew,
                ]
            )
            * scale
        )
        surplus += np.maximum(surplus, 0) * c.interest / 100 + revenue - costs
        failed |= surplus < 0
        rows.append(
            dict(
                year=k + 1,
                ruin=(failed.mean(axis=1) * 100).tolist(),
                band=np.quantile(surplus[2], [0.05, 0.5, 0.95]).tolist(),
                median=np.median(surplus, axis=1).tolist(),
            )
        )
    return dict(rows=rows, quote=catquote, extra=extra / c.horizon)
