"""The printable loading plan and the spreadsheet.

A generated document is hard to assert on without re-implementing the
generator, so these check the things a broken one actually gets wrong: the file
is the format it claims, the pick list has a row per box, and the numbers on the
page came from the plan rather than from nowhere.
"""

from __future__ import annotations

import pytest

pytest.importorskip("matplotlib", reason="install the viz extra")
pytest.importorskip("openpyxl", reason="install the viz extra")

from openpyxl import load_workbook  # noqa: E402

from app.report import (  # noqa: E402
    item_list_xlsx,
    item_list_xlsx_bytes,
    loading_plan_pdf,
    loading_plan_pdf_bytes,
    paginate,
    pick_list_rows,
)
from core.solver_ep import solve  # noqa: E402
from tools.gen_demo import generate  # noqa: E402


@pytest.fixture
def solved():
    job = generate(vehicle_code="CNT-40DV", mix="mixed", fill=0.8, stops=3, seed=77)
    return job, solve(job)


def test_pdf_is_a_pdf(tmp_path, solved):
    job, plan = solved
    out = loading_plan_pdf(job, plan, tmp_path / "plan.pdf")
    data = out.read_bytes()
    assert data.startswith(b"%PDF-")
    assert data.rstrip().endswith(b"%%EOF")
    assert len(data) > 10_000


def test_pick_list_has_a_row_per_placed_box_in_order(solved):
    job, plan = solved
    rows = pick_list_rows(job, plan)
    assert len(rows) == len(plan.placements)
    assert [row[0] for row in rows] == [str(i) for i in range(1, len(plan.placements) + 1)]
    stop_orders = [int(row[1].split(".")[0]) for row in rows]
    assert stop_orders == sorted(stop_orders)

    ordered = sorted(plan.placements, key=lambda p: (p.stop.order, p.stop.place, p.seq))
    first = ordered[0]
    assert rows[0][1] == f"{first.stop.order}. {first.stop.place}"
    assert rows[0][2] == first.item_uid
    assert rows[0][3] == first.sku
    assert rows[0][4] == (
        f"{first.dims.l / 10:g}×{first.dims.w / 10:g}×{first.dims.h / 10:g}"
    )
    assert rows[0][5] in ("Stackable", "Non-Stackable")


def test_pagination_never_produces_a_document_with_no_pages():
    assert paginate([], size=10) == [[]]
    assert len(paginate([["x"]] * 10, size=4)) == 3
    assert len(paginate([["x"]] * 8, size=4)) == 2
    with pytest.raises(ValueError):
        paginate([["x"]], size=0)


def test_pdf_can_be_written_to_a_stream(solved):
    job, plan = solved
    assert loading_plan_pdf_bytes(job, plan).startswith(b"%PDF-")


def test_spreadsheet_lists_every_placement(tmp_path, solved):
    job, plan = solved
    out = item_list_xlsx(job, plan, tmp_path / "plan.xlsx")
    book = load_workbook(out)

    assert book.sheetnames[:2] == ["Summary", "Pick list"]
    sheet = book["Pick list"]
    assert sheet.max_row == len(plan.placements) + 1  # + header

    orders = [sheet.cell(row=r, column=1).value for r in range(2, sheet.max_row + 1)]
    assert orders == [p.seq for p in plan.placements]
    assert orders == sorted(orders), "the pick list has to be in loading order"


def test_spreadsheet_summary_matches_the_plan(tmp_path, solved):
    job, plan = solved
    book = load_workbook(item_list_xlsx(job, plan, tmp_path / "plan.xlsx"))
    facts = {
        row[0]: row[1]
        for row in book["Summary"].iter_rows(min_col=1, max_col=2, values_only=True)
    }
    assert facts["Job"] == plan.job_id
    assert facts["Boxes placed"] == plan.metrics.placed
    assert facts["Boxes left behind"] == plan.metrics.unplaced
    assert facts["Volume utilisation"] == pytest.approx(
        plan.metrics.volume_utilization, abs=1e-4
    )


def test_left_behind_sheet_appears_only_when_needed(tmp_path):
    crowded = generate(vehicle_code="CNT-20DV", mix="pallets", fill=2.0, seed=3)
    plan = solve(crowded)
    assert plan.unplaced
    book = load_workbook(item_list_xlsx(crowded, plan, tmp_path / "a.xlsx"))
    assert "Left behind" in book.sheetnames
    assert book["Left behind"].max_row == len(plan.unplaced) + 1

    roomy = generate(vehicle_code="TIR-1360", mix="cartons", fill=0.2, seed=4)
    easy = solve(roomy)
    assert not easy.unplaced
    assert "Left behind" not in load_workbook(
        item_list_xlsx(roomy, easy, tmp_path / "b.xlsx")
    ).sheetnames


def test_spreadsheet_can_be_written_to_a_stream(solved):
    job, plan = solved
    # xlsx is a zip; the magic number is the cheapest honest check.
    assert item_list_xlsx_bytes(job, plan).startswith(b"PK\x03\x04")


def test_reports_survive_a_plan_that_placed_nothing(tmp_path):
    from core import catalog
    from core.models import Dims, Item, ItemType, Job

    huge = ItemType(sku="HUGE", name="huge", dims=Dims(9000, 9000, 9000), weight_g=1000)
    job = Job(
        job_id="empty", vehicle=catalog.vehicle("CNT-20DV"),
        items=(Item(uid="0", type=huge),),
    )
    plan = solve(job)
    assert plan.placements == ()

    assert loading_plan_pdf(job, plan, tmp_path / "e.pdf").exists()
    book = load_workbook(item_list_xlsx(job, plan, tmp_path / "e.xlsx"))
    assert book["Pick list"].max_row == 1


def test_pdf_custom_layout_uses_cm_and_clean_stop_names(monkeypatch, tmp_path):
    from matplotlib.backends.backend_pdf import PdfPages

    from core import catalog
    from core.models import Item, Job, Stop

    vehicle = catalog.vehicle("TIR-1360")
    stackable_box = catalog.item_type("EUR-FULL")
    fragile_box = catalog.item_type("CRATE-FRAGILE")
    stops = [Stop("Bazargan", 1), Stop("Tehran", 2), Stop("Tabriz", 3)]
    job = Job(
        job_id="custom-pdf",
        vehicle=vehicle,
        items=(
            Item(uid="REF10-0", type=stackable_box, stop=stops[0]),
            Item(uid="REF20-1", type=fragile_box, stop=stops[1]),
            Item(uid="PLAIN30", type=stackable_box, stop=stops[2]),
        ),
    )
    plan = solve(job)

    captured_texts: list[list[str]] = []
    captured_axes: list[tuple[str, str, str, list[str], list[str]]] = []
    captured_headers: list[str] = []
    captured_rows: list[list[str]] = []
    orig_savefig = PdfPages.savefig

    def spy_savefig(self, figure=None, **kwargs):
        texts = [t.get_text() for t in figure.texts]
        if figure._suptitle is not None:
            texts.append(figure._suptitle.get_text())
        captured_texts.append(texts)
        for ax in figure.axes:
            if ax.get_xlabel():
                captured_axes.append((
                    ax.get_title(loc="left"),
                    ax.get_xlabel(),
                    ax.get_ylabel(),
                    [t.get_text() for t in ax.texts],
                    [ax.xaxis.get_major_formatter().format_data(2000.0)],
                ))
            for table in ax.tables:
                cells = table.get_celld()
                headers = [
                    cell.get_text().get_text()
                    for (r, c), cell in sorted(cells.items())
                    if r == 0
                ]
                captured_headers.extend(headers)
                max_row = max(r for r, _ in cells)
                for r in range(1, max_row + 1):
                    captured_rows.append([
                        cell.get_text().get_text()
                        for (row_idx, _c), cell in sorted(cells.items())
                        if row_idx == r
                    ])
        return orig_savefig(self, figure=figure, **kwargs)

    monkeypatch.setattr(PdfPages, "savefig", spy_savefig)

    out = loading_plan_pdf(job, plan, tmp_path / "custom.pdf")
    assert out.exists()

    page1_text = "\n".join(captured_texts[0])
    assert vehicle.name not in page1_text
    assert plan.algorithm not in page1_text
    assert "UTC" not in page1_text
    assert "all checks pass" not in page1_text
    assert "BALANCE" not in page1_text
    assert "Load in the order" not in page1_text
    assert "dashed rectangle" not in page1_text

    assert "LOADING PLAN — custom-pdf" in page1_text
    assert "VOLUME" in page1_text
    assert "PAYLOAD" in page1_text
    assert "PLACED" in page1_text
    assert "1. Bazargan" in page1_text
    assert "2. Tehran" in page1_text
    assert "3. Tabriz" in page1_text
    assert "620 kg" in page1_text
    assert "340 kg" in page1_text
    assert " t" not in page1_text
    assert "stop 1 (" not in page1_text

    assert captured_axes[0][:3] == (
        "SIDE ELEVATION", "CM FROM THE CLOSED END  →  DOORS", "HEIGHT (CM)"
    )
    assert captured_axes[1][:3] == (
        "TOP VIEW", "CM FROM THE CLOSED END  →  DOORS", "WIDTH (CM)"
    )
    assert "CENTRE OF GRAVITY" in captured_axes[0][3]
    assert captured_axes[0][4] == ["200"]

    page2_text = "\n".join(captured_texts[1])
    assert "PICK LIST — custom-pdf" in page2_text
    assert "BOXES 1–3 OF 3" in page2_text
    assert captured_headers == [
        "#", "STOP", "REFERENCE", "SKU", "SIZE CM", "STACKABILITY",
    ]
    assert captured_rows == [
        ["1", "1. Bazargan", "REF10", "EUR-FULL", "120×80×145", "Stackable"],
        ["2", "2. Tehran", "REF20", "CRATE-FRAGILE", "115×75×110", "Non-Stackable"],
        ["3", "3. Tabriz", "PLAIN30", "EUR-FULL", "120×80×145", "Stackable"],
    ]
