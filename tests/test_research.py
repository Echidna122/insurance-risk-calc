from io import BytesIO
import numpy as np
import pytest
from openpyxl import load_workbook
from fastapi.testclient import TestClient
from backend import model as m, research as lab
from backend.main import app

api = TestClient(app)


@pytest.mark.parametrize("family", ["Lognormal", "Gamma", "Empirical"])
def test_integrals(family):
    args = (
        {}
        if family != "Empirical"
        else dict(source="Custom", claims=list(range(1, 41)))
    )
    c = m.Case(
        family=family,
        terms=m.Terms(quota=12, lower=65),
        years=10000,
        frequency=5,
        **args,
    )
    r = m.preview(c)
    assert r == m.overview(c)["active"]
    paid = m.recover(m.simulate(c), c.terms)
    assert abs(r["recovery"] - lab.analytical(c)) < 5 * paid.std() / 100


def test_count_moments():
    c = m.Case(count_model="Negative binomial", dispersion=4, frequency=10)
    ids = m.simulate(c)[0]
    counts = np.bincount(ids, minlength=c.years)
    assert counts.mean() == pytest.approx(10, abs=0.12)
    assert counts.var() == pytest.approx(35, rel=0.04)


def test_de_candidates_checked_on_full_run():
    c = m.Case(years=10000, frequency=4, refine=True)
    rows = m.optimise(c)
    refined = [r for r in rows if r["refined"]]
    assert 1 <= len(refined) <= 6
    for r in refined:
        exact = m.preview(c.model_copy(update={"terms": r["terms"]}))
        assert r["price"] == exact["price"]
        assert r["ruin"] == exact["ruin"]


def test_backtest_no_lookahead():
    if not m.DATA.exists():
        pytest.skip("Optional fire data")
    r = lab.backtest(m.Terms())
    assert len(r) == 8 and r[0]["year"] == 1983
    np.testing.assert_allclose(r[3]["recent"], np.mean([v["actual"] for v in r[:3]]))
    assert r[0]["gross"] == pytest.approx(400.34040378198)
    assert sum(lab.YEAR_SIZES) == 2167


def test_stress_threshold():
    c = m.Case(years=10000, frequency=20)
    r = lab.sensitivity(c)
    assert r["cells"][2][2] == pytest.approx(m.preview(c)["ruin"])
    assert np.all(np.diff(r["cells"], axis=1) >= 0)
    assert lab.sensitivity(c.model_copy(update={"tolerance": 100}))["breach"] is None


def test_event_limit():
    c = lab.Horizon(event_attach=5, event_limit=10)
    assert lab.event_payments(np.array([2.0, 5.0, 10.0, 20.0]), c).tolist() == [
        0,
        0,
        5,
        10,
    ]


@pytest.mark.parametrize("option", [{"event_rate": 0}, {"event_limit": 0}])
def test_no_event_premium(option):
    c = lab.Horizon(years=10000, frequency=1, horizon=3, **option)
    r = lab.capital(c)
    assert r["quote"] == r["extra"] == 0
    assert all(v["ruin"][1] == v["ruin"][2] for v in r["rows"])


def test_capital_monotone():
    r = lab.capital(lab.Horizon(years=10000, horizon=5, reinstatements=0))
    assert r["extra"] == 0
    assert np.all(np.diff([a["ruin"] for a in r["rows"]], axis=0) >= 0)


@pytest.mark.parametrize("path", ["research", "sensitivity", "capital", "preview"])
def test_endpoints(path):
    r = api.post("/api/" + path, json={"years": 10000, "frequency": 5})
    assert r.status_code == 200


def test_audit_workbook():
    payload = api.post(
        "/api/excel",
        json={
            "years": 10000,
            "frequency": 10,
            "terms": {"quota": 17, "stop": 4, "limit": 7},
        },
    ).content
    wb = load_workbook(BytesIO(payload), read_only=True)
    assert "Assumptions!$B$" in wb["Claims"]["C2"].value
    assert "Claims!G" in wb["Audit"]["B2"].value
    assert wb["Audit"]["F21"].value == "=D21-E21"
    cached = load_workbook(BytesIO(payload), read_only=True, data_only=True)
    assert (
        max(
            abs(v[0])
            for v in cached["Audit"].iter_rows(
                min_row=2, max_row=21, min_col=6, max_col=6, values_only=True
            )
        )
        < 1e-7
    )


def test_applied_winner_preserves_validation():
    case = m.Case(years=10000, frequency=10)
    winner = m.optimise(case)[0]
    applied = case.model_copy(update={"terms": winner["terms"]})
    assert winner["validation"] == m.overview(applied)["validation"]
