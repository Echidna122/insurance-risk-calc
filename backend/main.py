import numpy as np
import csv
import io
import zipfile
import threading
from pathlib import Path
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.staticfiles import StaticFiles
from openpyxl import load_workbook
import xlsxwriter
from . import model as m, research

app = FastAPI(title="Insurance Risk Calculator")
slots = threading.BoundedSemaphore(1)


@app.get("/api/default")
def default():
    return m.Case()


@app.post("/api/import")
async def read_claims(request: Request):
    data = bytearray()
    async for block in request.stream():
        data.extend(block)
        if len(data) > 2000000:
            raise HTTPException(413, "File exceeds 2 MB.")
    try:
        if data.startswith(b"PK"):
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                if sum(a.file_size for a in z.infolist()) > 15000000:
                    raise ValueError
            book = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
            rows = book.worksheets[0].iter_rows(values_only=True, max_col=1)
        else:
            rows = csv.reader(io.StringIO(data.decode("utf-8-sig")))
        if str(next(rows)[0]).strip().lower() != "loss":
            raise ValueError
        vals = []
        for row in rows:
            if row and row[0] is not None:
                vals.append(float(row[0]))
                if len(vals) > 20000:
                    raise ValueError
        return m.Case(source="Custom", family="Empirical", claims=vals).claims
    except Exception as e:
        raise HTTPException(
            422,
            "Use CSV or XLSX with first column named loss and 20–20,000 positive amounts up to 100,000. Include at least three distinct values.",
        ) from e


def excel(c):
    buf = io.BytesIO()
    wb = xlsxwriter.Workbook(buf, {"in_memory": True})
    title = wb.add_format({"bold": True, "bg_color": "#163444", "font_color": "white"})
    ws = wb.add_worksheet("Assumptions")
    ws.set_column(0, 1, 29)
    ws.write_row(0, 0, ["Case • " + c.source, "Value"], title)
    for i, pair in enumerate(
        {**c.model_dump(exclude={"claims", "terms"}), **c.terms.model_dump()}.items(), 1
    ):
        ws.write_row(i, 0, pair)
    sim = m.simulate(c)
    g = sim[2]
    parts = m.recover(sim, c.terms, True)
    ceded = m.recover(sim, c.terms)
    active = m.metrics(c, g, ceded)
    results = wb.add_worksheet("Comparison")
    results.set_column(0, 16, 21)
    results.set_column(0, 0, 30)
    rows = [
        dict(name="No reinsurance", **m.metrics(c, g, g * 0)),
        dict(name="Selected", **active),
        dict(name="Independent check", **m.validation(c, active["price"])),
        *m.stress(c)[1:],
    ]
    keys = list(rows[0])
    keys.remove("interval")
    results.write_row(0, 0, keys, title)
    for i, r in enumerate(rows, 1):
        results.write_row(i, 0, [r[k] for k in keys])
    results.freeze_panes(1, 1)
    detail = wb.add_worksheet("Reconciliation")
    detail.set_column(0, 9, 19)
    detail.write_row(
        0,
        0,
        [
            "Year",
            "Gross",
            "Quota share",
            "Layer 1",
            "Layer 2",
            "Stop loss",
            "Net",
            "Python net",
            "Difference",
        ],
        title,
    )
    for i, values in enumerate(zip(g, *parts, g - ceded), 1):
        if i > 10000:
            break
        detail.write_row(i, 0, [i, *values[:-1]])
        n = i + 1
        detail.write_formula(i, 6, f"=B{n}-SUM(C{n}:F{n})", None, values[-1])
        detail.write(i, 7, values[-1])
        detail.write_formula(i, 8, f"=G{n}-H{n}", None, 0)
    detail.freeze_panes(1, 1)
    # Independently reconstruct every individual payment for the first 20 years.
    fmt = wb.add_format({"num_format": "#,##0.0000;[Red](#,##0.0000);0.0000"})
    terms = list({**c.model_dump(exclude={"claims", "terms"}), **c.terms.model_dump()})

    def ref(name):
        return f"Assumptions!$B${terms.index(name) + 2}"

    audit = wb.add_worksheet("Claims")
    audit.set_column(0, 6, 18)
    audit.write_row(
        0,
        0,
        [
            "Year",
            "Gross",
            "Quota share",
            "After quota",
            "Layer 1",
            "Layer 2",
            "Retained",
        ],
        title,
    )
    audit.freeze_panes(1, 1)
    check = wb.add_worksheet("Audit")
    check.set_column(0, 6, 20)
    check.write_row(
        0,
        0,
        ["Year", "Before stop", "Stop loss", "Formula net", "Python net", "Difference"],
        title,
    )
    check.freeze_panes(1, 1)
    offset = 1
    for year in range(20):
        start = offset + 1
        for amount in sim[1][
            np.searchsorted(sim[0], year) : np.searchsorted(sim[0], year + 1)
        ]:
            row = offset + 1
            audit.write(offset, 0, year + 1)
            audit.write(offset, 1, amount, fmt)
            q = amount * c.terms.quota / 100
            rest = amount - q
            audit.write_formula(offset, 2, f"=B{row}*{ref('quota')}/100", fmt, q)
            audit.write_formula(offset, 3, f"=B{row}-C{row}", fmt, rest)
            net = rest
            for j, (lo, hi, share) in enumerate(
                [("attachment", "split", "lower"), ("split", "ceiling", "upper")], 4
            ):
                pay = (
                    max(0, min(rest, getattr(c.terms, hi)) - getattr(c.terms, lo))
                    * getattr(c.terms, share)
                    / 100
                )
                net -= pay
                audit.write_formula(
                    offset,
                    j,
                    f"=MAX(0,MIN(D{row},{ref(hi)})-{ref(lo)})*{ref(share)}/100",
                    fmt,
                    pay,
                )
            audit.write_formula(offset, 6, f"=D{row}-E{row}-F{row}", fmt, net)
            offset += 1
        i = year + 1
        row = i + 1
        before = g[year] - sum(part[year] for part in parts[:3])
        check.write(i, 0, i)
        check.write_formula(
            i,
            1,
            f"=SUM(Claims!G{start}:G{offset})" if offset >= start else "=0",
            fmt,
            before,
        )
        check.write_formula(
            i,
            2,
            f"=MIN(MAX(B{row}-{ref('stop')},0),{ref('limit')})",
            fmt,
            parts[3][year],
        )
        check.write_formula(i, 3, f"=B{row}-C{row}", fmt, before - parts[3][year])
        check.write(i, 4, g[year] - ceded[year], fmt)
        check.write_formula(
            i,
            5,
            f"=D{row}-E{row}",
            fmt,
            before - parts[3][year] - g[year] + ceded[year],
        )
    check.conditional_format(
        "F2:F21",
        {
            "type": "cell",
            "criteria": "not between",
            "minimum": -1e-7,
            "maximum": 1e-7,
            "format": wb.add_format({"bg_color": "#FFD4CC"}),
        },
    )
    check.write(
        23,
        0,
        "Change treaty terms on Assumptions to compare formula payments with the original Python run.",
    )
    wb.close()
    return Response(
        buf.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )


@app.post("/api/capital")
def projection(c: research.Horizon):
    if c.source == "Danish fire" and not m.DATA.exists():
        raise HTTPException(422, "Run fetch_data.py first.")
    with slots:
        return research.capital(c)


@app.post("/api/{operation}")
def calculate(operation: str, c: m.Case):
    fn = {
        "validate": lambda case: case,
        "overview": m.overview,
        "preview": m.preview,
        "optimise": m.optimise,
        "stress": m.stress,
        "fit": m.fit,
        "research": research.research,
        "sensitivity": research.sensitivity,
        "excel": excel,
    }.get(operation)
    if not fn:
        raise HTTPException(404, "Unknown operation.")
    if c.source == "Danish fire" and not m.DATA.exists():
        raise HTTPException(422, "Run fetch_data.py to enable Danish fire.")
    with slots:
        return fn(c)


dist = Path(__file__).resolve().parents[1] / "dist"
if dist.exists():
    app.mount("/", StaticFiles(directory=dist, html=True), name="app")
