from io import BytesIO
import numpy as np
import pytest
from fastapi.testclient import TestClient
from openpyxl import Workbook, load_workbook
from backend import model as m
from backend.main import app

api = TestClient(app)


@pytest.mark.parametrize("family", ["Gamma", "Lognormal"])
def test_compound(family):
    c = m.Case(years=25000, frequency=8, family=family)
    g = m.simulate(c)[2]
    assert abs(g.mean() - c.frequency * c.mean) < 5 * g.std() / np.sqrt(len(g))
    assert g.var() == pytest.approx(c.frequency * c.mean**2 * (1 + c.cv**2), rel=0.14)
    np.testing.assert_array_equal(g, m.simulate(c)[2])


def test_boundary_and_order():
    x = np.array([1.0, 2.0, 6.0, 12.0, 20.0])
    sim = np.arange(5), x, x
    np.testing.assert_allclose(m.recover(sim, m.Terms()), [0, 0, 4, 8.8, 8.8])
    sim = np.array([0, 0]), np.array([10.0, 30.0]), np.array([40.0])
    # 50% quota leaves 5 and 15. XL pays 3+10, annual pays min(7-4,2).
    np.testing.assert_allclose(
        m.recover(sim, m.Terms(quota=50, upper=100, stop=4, limit=2)), [35]
    )


def test_accounting():
    c = m.Case(years=10000, frequency=4)
    sim = m.simulate(c)
    g = sim[2]
    for q in (0, 40, 100):
        t = m.Terms(quota=q, stop=10, limit=5)
        y = m.recover(sim, t)
        assert np.all((y >= 0) & (y <= g))
        np.testing.assert_allclose(y, sum(m.recover(sim, t, True)))
        r = m.metrics(c, g, y)
        assert r["tail"] >= r["var"]
        assert r["profit"] == pytest.approx(
            c.premium * 0.85 - g.mean() - y.mean() * 0.2
        )


def test_search():
    rows = m.optimise(m.Case(years=10000, frequency=5))
    assert "validation" in rows[0]
    assert rows[0]["profit"] == max(r["profit"] for r in rows if r["feasible"])
    rows = m.optimise(
        m.Case(years=10000, frequency=5, budget=0, tolerance=0, capital=0, premium=0.01)
    )
    assert not any(r["feasible"] for r in rows)


def test_empirical():
    x = list(range(1, 21))
    c = m.Case(source="Custom", family="Empirical", claims=x, years=10000, frequency=1)
    assert set(m.simulate(c)[1]) == set(x)
    if m.DATA.exists():
        assert len(m.sample(m.Case(source="Danish fire", family="Empirical"))) == 2167


@pytest.mark.parametrize(
    "bad",
    [
        {"terms": {"split": 1}},
        {"cv": 0},
        {"frequency": 500},
        {"claims": [1], "source": "Custom", "family": "Empirical"},
    ],
)
def test_validation(bad):
    assert api.post("/api/overview", json=bad).status_code == 422


def test_files():
    assert api.post("/api/import", content=b"bad").status_code == 422
    book = Workbook()
    book.active.append(["loss"])
    for i in range(1, 31):
        book.active.append([i])
    b = BytesIO()
    book.save(b)
    assert api.post("/api/import", content=b.getvalue()).json() == list(range(1, 31))
    csv = b"loss\n" + b"1\n2\n3\n" * 10
    assert len(api.post("/api/import", content=csv).json()) == 30
    output = api.post("/api/excel", json={"frequency": 1, "years": 10000})
    w = load_workbook(BytesIO(output.content), read_only=True)
    assert w["Reconciliation"]["G2"].value == "=B2-SUM(C2:F2)"
    assert w["Comparison"]["A3"].value == "Selected"


@pytest.mark.parametrize("path", ["overview", "optimise", "fit", "stress"])
def test_api(path):
    assert (
        api.post("/api/" + path, json={"frequency": 3, "years": 10000}).status_code
        == 200
    )


@pytest.mark.parametrize("objective", ["profit", "tail", "shortfall"])
def test_objective_and_paired_holdout(objective):
    c = m.Case(years=10000, frequency=8, objective=objective, include_stop=True)
    rows = m.optimise(c)
    winner = rows[0]
    assert any(row["terms"].limit > 0 for row in rows)
    field = {"profit": "profit", "tail": "tail", "shortfall": "ruin"}[objective]
    criterion = max if field == "profit" else min
    assert winner[field] == criterion(r[field] for r in rows if r["feasible"])
    delta = winner["validation"]["profit"] - winner["benchmark"]["profit"]
    assert np.mean(winner["profit_change"]) == pytest.approx(delta)
    assert winner["price"] == winner["validation"]["price"]
    assert winner["benchmark"]["price"] == pytest.approx(
        m.overview(c)["active"]["price"]
    )


def test_interval_screen():
    case = m.Case(years=10000, frequency=1, budget=0, tolerance=0.01, capital=10000)
    assert m.optimise(case)[0]["feasible"]
    strict = m.optimise(case.model_copy(update={"conservative": True}))
    assert not any(row["feasible"] for row in strict)
    assert all(row["assessed"] == row["interval"][1] for row in strict)
