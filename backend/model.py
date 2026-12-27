"""Annual compound Poisson model. Monetary inputs share a single display unit."""

from pathlib import Path
from typing import Literal
import numpy as np
from pydantic import BaseModel, Field, ConfigDict, model_validator
from scipy import stats, optimize

DATA = Path(__file__).resolve().parents[1] / "data" / "danish.csv"


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Terms(Model):
    quota: float = Field(0, ge=0, le=100)
    attachment: float = Field(2, ge=0, le=1e5)
    split: float = Field(6, ge=0, le=1e5)
    ceiling: float = Field(12, ge=0, le=1e5)
    lower: float = Field(100, ge=0, le=100)
    upper: float = Field(80, ge=0, le=100)
    stop: float = Field(80, ge=0, le=1e6)
    limit: float = Field(0, ge=0, le=1e6)

    @model_validator(mode="after")
    def ordered(self):
        if not self.attachment < self.split < self.ceiling:
            raise ValueError(
                "Attachment must be below the layer boundary and the boundary below the ceiling."
            )
        return self


class Case(Model):
    source: Literal["Synthetic", "Danish fire", "Custom"] = "Synthetic"
    family: Literal["Lognormal", "Gamma", "Empirical"] = "Lognormal"
    claims: list[float] = Field(default_factory=list, max_length=20000)
    count_model: Literal["Poisson", "Negative binomial"] = "Poisson"
    dispersion: float = Field(12, ge=0.5, le=10000)
    refine: bool = False
    frequency: float = Field(35, gt=0, le=500)
    mean: float = Field(1.6, ge=0.000001, le=1e5)
    cv: float = Field(1.5, ge=0.05, le=5)
    premium: float = Field(82, gt=0, le=1e6)
    expense: float = Field(15, ge=0, le=100)
    capital: float = Field(30, ge=0, le=1e6)
    loading: float = Field(20, ge=0, le=200)
    years: Literal[10000, 25000, 50000, 100000] = 50000
    seed: int = Field(42, ge=0, le=2**32 - 2)
    objective: Literal["profit", "tail", "shortfall"] = "profit"
    conservative: bool = False
    include_stop: bool = False
    budget: float = Field(19, ge=0, le=1e6)
    tolerance: float = Field(1, ge=0, le=100)
    terms: Terms = Field(default_factory=Terms)

    @model_validator(mode="after")
    def valid(self):
        if self.frequency * self.years > 6000000:
            raise ValueError(
                "Choose fewer years or a lower frequency (maximum 6 million expected claims)."
            )
        if self.source == "Custom" and (
            len(self.claims) < 20
            or min(self.claims) <= 0
            or max(self.claims) > 1e5
            or len(set(self.claims)) < 3
        ):
            raise ValueError(
                "Supply 20–20,000 positive losses up to 100,000 with at least three distinct values."
            )
        if self.source != "Synthetic" and self.family != "Empirical":
            raise ValueError("Use empirical sampling for observed claims.")
        if self.source == "Synthetic" and self.family not in ("Lognormal", "Gamma"):
            raise ValueError("Choose Gamma or Lognormal for synthetic data.")
        return self


def sample(c):
    if c.source == "Danish fire":
        return np.loadtxt(DATA, delimiter=",", skiprows=1, usecols=1)
    if c.source == "Custom":
        return np.array(c.claims)
    s = np.sqrt(np.log1p(c.cv**2))
    if c.family == "Gamma":
        return stats.gamma(c.cv**-2, scale=c.mean * c.cv**2)
    return stats.lognorm(s, scale=c.mean * np.exp(-s * s / 2))


def simulate(c, seed=None, frequency=1, severity=1):
    rng = np.random.default_rng(c.seed if seed is None else seed)
    mu = c.frequency * frequency
    counts = (
        rng.poisson(mu, c.years)
        if c.count_model == "Poisson"
        else rng.negative_binomial(
            c.dispersion, c.dispersion / (c.dispersion + mu), c.years
        )
    )
    idx = np.repeat(np.arange(c.years), counts)
    d = sample(c)
    x = (
        rng.choice(d, len(idx))
        if isinstance(d, np.ndarray)
        else d.rvs(size=len(idx), random_state=rng)
    ) * severity
    return idx, x, np.bincount(idx, x, minlength=c.years).astype(float, copy=False)


def recover(sim, t, parts=False):
    idx, x, gross = sim

    def total(z):
        return np.bincount(idx, z, minlength=len(gross)).astype(float, copy=False)

    quota = gross * (t.quota / 100)
    rest = x * (1 - t.quota / 100)
    a = total(np.clip(rest - t.attachment, 0, t.split - t.attachment)) * (t.lower / 100)
    b = total(np.clip(rest - t.split, 0, t.ceiling - t.split)) * (t.upper / 100)
    stop = np.clip(gross - quota - a - b - t.stop, 0, t.limit)
    if parts:
        return quota, a, b, stop
    return np.minimum(gross, quota + a + b + stop)


def metrics(c, gross, ceded, price=None):
    net = gross - ceded
    if price is None:
        price = ceded.mean() * (1 + c.loading / 100)
    result = c.premium * (1 - c.expense / 100) - price - net
    ruin = (result < -c.capital).mean()
    n = len(net)
    # Wilson interval remains informative when no failures were observed.
    z = 1.96
    mid = ruin + z * z / (2 * n)
    radius = z * np.sqrt(ruin * (1 - ruin) / n + z * z / (4 * n * n))
    q = np.quantile(net, [0.95, 0.99, 0.995])
    return dict(
        price=price,
        profit=result.mean(),
        ruin=100 * ruin,
        interval=[100 * (mid + i * radius) / (1 + z * z / n) for i in [-1, 1]],
        loss=net.mean(),
        sd=net.std(),
        se=net.std() / np.sqrt(n),
        recovery=ceded.mean(),
        var95=q[0],
        var99=q[1],
        var=q[2],
        tail=np.partition(net, n - n // 200)[-n // 200 :].mean(),
        buffer=q[2] - net.mean(),
        raroc=100 * result.mean() / (q[2] - net.mean())
        if q[2] > net.mean() + 1e-9
        else None,
    )


def distribution(g, n):
    end = float(np.quantile(g, 0.999)) * 1.03 or 1
    bins = np.linspace(0, end, 91)
    return dict(
        x=((bins[1:] + bins[:-1]) / 2).tolist(),
        gross=(np.histogram(g, bins)[0] * 100 / len(g)).tolist(),
        net=(np.histogram(n, bins)[0] * 100 / len(g)).tolist(),
        width=end / 90,
    )


def preview(c):
    sim = simulate(c)
    return metrics(c, sim[2], recover(sim, c.terms))


def validation(c, price):
    fresh = simulate(c, c.seed + 1)
    return metrics(c, fresh[2], recover(fresh, c.terms), price)


def overview(c):
    sim = simulate(c)
    g = sim[2]
    ceded = recover(sim, c.terms)
    m = metrics(c, g, ceded)
    d = sample(c)
    result = dict(
        base=metrics(c, g, np.zeros_like(g)),
        active=m,
        chart=distribution(g, g - ceded),
        layers=[p.mean() for p in recover(sim, c.terms, True)],
        expected=c.frequency * d.mean(),
        count=len(sim[0]),
        comparisons=[
            dict(name="Quota share · 25%", **metrics(c, g, g * 0.25)),
            dict(
                name="Per claim · 5 xs 2",
                **metrics(c, g, recover(sim, Terms(split=5, ceiling=7, upper=100))),
            ),
            dict(
                name="Annual stop loss",
                **metrics(c, g, np.clip(g - c.premium * 0.8, 0, c.premium * 0.4)),
            ),
        ],
    )
    del sim
    result["validation"] = validation(c, m["price"])
    return result


def stress(c):
    initial = simulate(c)
    price = recover(initial, c.terms).mean() * (1 + c.loading / 100)
    rows = []
    for name, f, s, p, d in [
        ("Base case", 1, 1, 1, 1),
        ("Severity +20%", 1, 1.2, 1, 1),
        ("Frequency +25%", 1.25, 1, 1, 1),
        ("Treaty price +30%", 1, 1, 1.3, 1),
        ("20% recovery default", 1, 1, 1, 0.8),
        ("All shocks", 1.25, 1.2, 1.3, 0.8),
    ]:
        sim = initial if f == s == 1 else simulate(c, frequency=f, severity=s)
        rows.append(
            dict(name=name, **metrics(c, sim[2], recover(sim, c.terms) * d, price * p))
        )
    return rows


def refine(c, sim, mean):
    # A bounded pilot keeps runtime independent of total simulation size.
    n = min(5000, max(1000, int(250000 / max(c.frequency, 1))))
    cut = np.searchsorted(sim[0], n)
    pilot = sim[0][:cut], sim[1][:cut], sim[2][:n]

    def terms(z):
        a, width, q = z
        return Terms(
            attachment=a, split=a + width / 2, ceiling=a + width, upper=100, quota=q
        )

    def score(z):
        r = metrics(c, pilot[2], recover(pilot, terms(z)))
        risk = r["interval"][1] if c.conservative else r["ruin"]
        scale = max(mean * c.frequency, 0.0001)
        excess = max(0, r["price"] - c.budget) / scale + max(
            0, risk - c.tolerance
        ) / max(1, c.tolerance)
        objective = {
            "profit": -r["profit"] / scale,
            "shortfall": r["ruin"],
            "tail": r["tail"] / scale,
        }[c.objective]
        return objective + 100 * excess

    bound = min(50000, max(0.001, mean * 12))
    result = optimize.differential_evolution(
        score,
        [(0, bound), (bound / 1000, bound), (0, 75)],
        seed=c.seed,
        maxiter=12,
        popsize=5,
        polish=False,
    )
    return [
        terms(result.population[i]) for i in np.argsort(result.population_energies)[:6]
    ]


def optimise(c):
    sim = simulate(c)
    mean = sample(c).mean()
    grid = [Terms(lower=0, upper=0), c.terms]
    for share in (0, 15, 30, 50):
        grid.append(Terms(quota=share, lower=0, upper=0))
        for a in (0.5, 1, 2, 4):
            for width in (2, 5, 12):
                if (a + width) * mean > 1e5:
                    continue
                grid.append(
                    Terms(
                        quota=share,
                        attachment=a * mean,
                        split=(a + width / 2) * mean,
                        ceiling=(a + width) * mean,
                        upper=100,
                    )
                )
    if c.include_stop:
        # Standalone aggregate covers scaled to expected annual gross loss.
        expected = c.frequency * mean
        for threshold in (0.8, 1, 1.25, 1.5, 2):
            for width in (0.25, 0.5, 1, 2):
                if max(threshold, width) * expected <= 1e6:
                    grid.append(
                        Terms(
                            lower=0,
                            upper=0,
                            stop=expected * threshold,
                            limit=expected * width,
                        )
                    )
    refined = refine(c, sim, mean) if c.refine else []
    rows = []
    for t in grid + refined:
        if any(r["terms"] == t for r in rows):
            continue
        if t.lower == t.upper == 0:
            proportional = sim[2] * (t.quota / 100)
            payments = proportional + np.clip(
                sim[2] - proportional - t.stop, 0, t.limit
            )
        else:
            payments = recover(sim, t)
        m = metrics(c, sim[2], payments)
        assessed = m["interval"][1] if c.conservative else m["ruin"]
        rows.append(
            dict(
                terms=t,
                feasible=bool(m["price"] <= c.budget and assessed <= c.tolerance),
                refined=t in refined,
                assessed=assessed,
                **m,
            )
        )

    def rank(row):
        primary = {
            "profit": -row["profit"],
            "tail": row["tail"],
            "shortfall": row["ruin"],
        }[c.objective]
        return not row["feasible"], primary, -row["profit"], row["tail"]

    rows.sort(key=rank)
    del sim
    if rows[0]["feasible"]:
        hold = simulate(c, c.seed + 1)
        winner = rows[0]
        current = next(row for row in rows if row["terms"] == c.terms)
        win_paid = recover(hold, winner["terms"])
        old_paid = recover(hold, c.terms)
        winner["validation"] = metrics(c, hold[2], win_paid, winner["price"])
        winner["benchmark"] = metrics(c, hold[2], old_paid, current["price"])
        # Paired differences cancel common gross loss fluctuations. Quotes are fixed.
        diff = win_paid - old_paid - (winner["price"] - current["price"])
        margin = 1.96 * diff.std(ddof=1) / np.sqrt(len(diff))
        winner["profit_change"] = [diff.mean() - margin, diff.mean() + margin]
    return rows


def fit(c):
    d = sample(c)
    x = d if isinstance(d, np.ndarray) else d.rvs(size=3000, random_state=c.seed)
    rows = []
    for dist in (stats.lognorm, stats.gamma, stats.weibull_min, stats.lomax):
        try:
            params = dist.fit(x, floc=0)
            loglik = dist.logpdf(x, *params).sum()
            ks = stats.kstest(x, dist.cdf, args=params).statistic
            if np.isfinite([loglik, ks, *params]).all():
                rows.append(
                    dict(
                        name=dist.name,
                        shape=params[0],
                        scale=params[2],
                        aic=4 - 2 * loglik,
                        bic=2 * np.log(len(x)) - 2 * loglik,
                        ks=ks,
                    )
                )
        except (ValueError, RuntimeError, FloatingPointError):
            pass
    return dict(
        size=len(x),
        mean=x.mean(),
        max=x.max(),
        p99=np.quantile(x, 0.99),
        fits=sorted(rows, key=lambda r: r["aic"]),
    )
