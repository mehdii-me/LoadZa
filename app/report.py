"""Printable loading plan and spreadsheet item list.

The PDF is produced with matplotlib rather than an HTML-to-PDF engine.
WeasyPrint and its relatives need GTK or Qt native libraries, which turns
"install and run" into an afternoon on Windows; matplotlib is already a
dependency of the schematic renderer and draws both the diagrams and the tables
here. The document is plain and dense on purpose -- it goes on a clipboard, not
in a brochure.

Two pages:

1. The load: header, metrics, the validator's verdict, and side and top views.
2. The pick list: every box in loading order, so a person can work down it.

Both extras are optional; ``core`` still has no third-party dependencies.
"""

from __future__ import annotations

from datetime import UTC, datetime
from io import BytesIO
from pathlib import Path
from typing import BinaryIO

from core.models import Job, Plan, Stop, is_stackable
from core.validator import validate
from tools.view import stop_style

#: Rows per pick-list page. Generous spacing keeps the table legible on print.
ROWS_PER_PAGE = 28

_PAGE_BG = "#F8FAFC"
_CARD_BG = "#FFFFFF"
_CARD_BORDER = "#E2E8F0"
_HEADER_BG = "#0F172A"
_ACCENT_INDIGO = "#594AE2"
_ACCENT_TEAL = "#0D9488"
_ACCENT_BLUE = "#2563EB"
_INK_DARK = "#0F172A"
_INK_BODY = "#334155"
_INK_SUB = "#64748B"
_INK_LIGHT = "#94A3B8"
_PAGE_ASPECT = 8.27 / 11.69


def _stamp() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")


def _verdict(job: Job, plan: Plan) -> tuple[str, str]:
    """(text, colour). An unchecked plan is never reported as clean."""
    report = validate(job, plan)
    if not report.violations:
        return "all checks pass", "#0a7a0a"
    return report.summary(), "#d03b3b"


def _fmt_kg(weight_g: int) -> str:
    """Format a gram weight in kilograms."""
    if weight_g % 1000 == 0:
        return f"{weight_g // 1000} kg"
    return f"{weight_g / 1000:.2f}".rstrip("0").rstrip(".") + " kg"


def _draw_card(
    figure,
    x: float,
    y: float,
    w: float,
    h: float,
    *,
    facecolor: str = _CARD_BG,
    edgecolor: str = _CARD_BORDER,
    accent_color: str | None = None,
    zorder: float = 0.5,
) -> None:
    """Draw a crisp rounded card container on the page."""
    from matplotlib.patches import FancyBboxPatch, Rectangle

    figure.patches.append(
        FancyBboxPatch(
            (x, y),
            w,
            h,
            boxstyle="round,pad=0,rounding_size=0.007",
            mutation_aspect=_PAGE_ASPECT,
            transform=figure.transFigure,
            facecolor=facecolor,
            edgecolor=edgecolor,
            linewidth=0.8,
            zorder=zorder,
        )
    )
    if accent_color is not None:
        figure.patches.append(
            Rectangle(
                (x + 0.008, y + h - 0.0032),
                w - 0.016,
                0.0032,
                transform=figure.transFigure,
                facecolor=accent_color,
                edgecolor="none",
                zorder=zorder + 0.2,
            )
        )


def _draw_header(
    figure,
    title: str,
    page_num: int,
    total_pages: int,
    *,
    right_eyebrow: str | None = None,
) -> None:
    """Draw the executive dark-slate top banner and title."""
    from matplotlib.patches import Rectangle

    figure.add_artist(
        Rectangle(
            (0.0, 0.918),
            1.0,
            0.076,
            transform=figure.transFigure,
            facecolor=_HEADER_BG,
            edgecolor="none",
            zorder=1,
        )
    )
    figure.add_artist(
        Rectangle(
            (0.0, 0.994),
            1.0,
            0.006,
            transform=figure.transFigure,
            facecolor=_ACCENT_INDIGO,
            edgecolor="none",
            zorder=2,
        )
    )
    figure.text(
        0.055,
        0.973,
        "LOADZA  ·  CARGO ENGINEERING REPORT",
        fontsize=6.8,
        fontweight="bold",
        color=_INK_LIGHT,
        zorder=5,
    )
    figure.suptitle(
        title,
        x=0.055,
        y=0.953,
        ha="left",
        fontsize=15.5,
        fontweight="bold",
        color="#FFFFFF",
    )
    if figure._suptitle is not None:
        figure._suptitle.set_zorder(5)
    if right_eyebrow is not None:
        figure.text(
            0.945,
            0.973,
            right_eyebrow,
            ha="right",
            fontsize=6.8,
            fontweight="bold",
            color=_INK_LIGHT,
            zorder=5,
        )
    figure.text(
        0.945,
        0.944,
        f"PAGE {page_num} OF {total_pages}",
        ha="right",
        va="center",
        fontsize=7.8,
        fontweight="bold",
        color="#CBD5E1",
        zorder=5,
    )


def _draw_footer(figure, page_num: int, total_pages: int) -> None:
    """Draw a subtle hairline footer on every page."""
    from matplotlib.lines import Line2D

    figure.add_artist(
        Line2D(
            [0.055, 0.945],
            [0.036, 0.036],
            transform=figure.transFigure,
            color=_CARD_BORDER,
            linewidth=0.7,
            zorder=2,
        )
    )
    figure.text(
        0.055,
        0.022,
        "LOADZA CARGO PLANNING",
        fontsize=6.5,
        fontweight="bold",
        color=_INK_LIGHT,
        zorder=5,
    )
    figure.text(
        0.945,
        0.022,
        f"PAGE {page_num} OF {total_pages}",
        ha="right",
        fontsize=6.5,
        fontweight="bold",
        color=_INK_LIGHT,
        zorder=5,
    )


def _draw_kpis(figure, metrics) -> None:
    """Render the three executive KPI cards with utilization progress bars."""
    from matplotlib.patches import Rectangle

    total_items = metrics.placed + metrics.unplaced
    placed_ratio = metrics.placed / total_items if total_items > 0 else 0.0
    cards = [
        (
            "VOLUME",
            f"{metrics.volume_utilization:.1%}",
            metrics.volume_utilization,
            _ACCENT_INDIGO,
        ),
        (
            "PAYLOAD",
            f"{metrics.weight_utilization:.1%}",
            metrics.weight_utilization,
            _ACCENT_TEAL,
        ),
        ("PLACED", f"{metrics.placed} / {total_items}", placed_ratio, _ACCENT_BLUE),
    ]
    card_w = 0.2833
    card_h = 0.078
    card_y = 0.822
    gap = 0.020

    for index, (label, value, ratio, accent) in enumerate(cards):
        cx = 0.055 + index * (card_w + gap)
        _draw_card(figure, cx, card_y, card_w, card_h, accent_color=accent)
        figure.text(
            cx + 0.016,
            card_y + 0.054,
            label,
            fontsize=7,
            fontweight="bold",
            color=_INK_SUB,
            zorder=5,
        )
        figure.text(
            cx + 0.016,
            card_y + 0.026,
            value,
            fontsize=15.5,
            fontweight="bold",
            color=_INK_DARK,
            zorder=5,
        )
        bar_w = card_w - 0.032
        bar_x = cx + 0.016
        bar_y = card_y + 0.011
        bar_h = 0.0055
        figure.add_artist(
            Rectangle(
                (bar_x, bar_y),
                bar_w,
                bar_h,
                transform=figure.transFigure,
                facecolor="#E2E8F0",
                edgecolor="none",
                zorder=4,
            )
        )
        fill_ratio = max(0.0, min(1.0, ratio))
        if fill_ratio > 0:
            figure.add_artist(
                Rectangle(
                    (bar_x, bar_y),
                    bar_w * fill_ratio,
                    bar_h,
                    transform=figure.transFigure,
                    facecolor=accent,
                    edgecolor="none",
                    zorder=5,
                )
            )


def _draw_breakdown(figure, job: Job, plan: Plan, top: float) -> None:
    """Per-stop counts and what was left behind, in structured summary cards."""
    from matplotlib.lines import Line2D
    from matplotlib.patches import FancyBboxPatch

    weights = {item.uid: item.weight_g for item in job.items}
    by_stop: dict[str, tuple[Stop, int, int]] = {}
    for p in plan.placements:
        _, boxes, weight = by_stop.get(p.stop.place, (p.stop, 0, 0))
        by_stop[p.stop.place] = (p.stop, boxes + 1, weight + weights[p.item_uid])

    sorted_stops = sorted(
        by_stop.values(), key=lambda entry: (entry[0].order, entry[0].place)
    )
    row_h = 0.020
    header_h = 0.030
    card_h = max(0.068, header_h + max(1, len(sorted_stops)) * row_h + 0.010)
    card_y = max(0.048, top - card_h)
    has_unplaced = bool(plan.unplaced)
    stop_w = 0.53 if has_unplaced else 0.89

    _draw_card(figure, 0.055, card_y, stop_w, card_h)
    figure.text(
        0.071,
        card_y + card_h - 0.018,
        "BY STOP",
        fontsize=7.2,
        fontweight="bold",
        color=_INK_SUB,
        zorder=5,
    )
    figure.add_artist(
        Line2D(
            [0.071, 0.055 + stop_w - 0.016],
            [card_y + card_h - 0.026, card_y + card_h - 0.026],
            transform=figure.transFigure,
            color=_CARD_BORDER,
            linewidth=0.6,
            zorder=4,
        )
    )

    y = card_y + card_h - 0.041
    swatch_h = 0.0095
    swatch_w = swatch_h / _PAGE_ASPECT
    for stop, boxes, weight in sorted_stops:
        colour, _ = stop_style(stop)
        figure.add_artist(
            FancyBboxPatch(
                (0.072, y - swatch_h / 2),
                swatch_w,
                swatch_h,
                boxstyle="round,pad=0,rounding_size=0.002",
                mutation_aspect=_PAGE_ASPECT,
                transform=figure.transFigure,
                facecolor=colour,
                edgecolor="none",
                zorder=5,
            )
        )
        figure.text(
            0.092,
            y,
            f"{stop.order}. {stop.place}",
            fontsize=8.2,
            fontweight="bold",
            color=_INK_DARK,
            va="center",
            zorder=5,
        )
        figure.text(
            0.055 + stop_w - 0.11,
            y,
            f"{boxes} BOXES",
            fontsize=7.5,
            color=_INK_SUB,
            va="center",
            ha="right",
            zorder=5,
        )
        figure.text(
            0.055 + stop_w - 0.018,
            y,
            _fmt_kg(weight),
            fontsize=8.2,
            fontweight="bold",
            color=_INK_DARK,
            va="center",
            ha="right",
            zorder=5,
        )
        y -= row_h

    if has_unplaced:
        reasons: dict[str, int] = {}
        for u in plan.unplaced:
            reasons[u.reason] = reasons.get(u.reason, 0) + 1
        detail = ", ".join(
            f"{count} {reason.replace('_', ' ').upper()}"
            for reason, count in sorted(reasons.items())
        )
        left_x = 0.055 + stop_w + 0.018
        left_w = 0.945 - left_x
        _draw_card(
            figure,
            left_x,
            card_y,
            left_w,
            card_h,
            facecolor="#FEF2F2",
            edgecolor="#FECACA",
            accent_color="#DC2626",
        )
        figure.text(
            left_x + 0.016,
            card_y + card_h - 0.018,
            "LEFT BEHIND",
            fontsize=7.2,
            fontweight="bold",
            color="#991B1B",
            zorder=5,
        )
        figure.text(
            left_x + 0.016,
            card_y + card_h - 0.041,
            f"{len(plan.unplaced)} BOXES DID NOT FIT\n({detail})",
            fontsize=7.8,
            fontweight="bold",
            color="#B91C1C",
            va="top",
            zorder=5,
        )


def _fmt_cm(mm: int) -> str:
    """Format a millimetre dimension or coordinate in centimetres."""
    return str(mm // 10) if mm % 10 == 0 else f"{mm / 10:.1f}"


def _extract_reference(item_uid: str) -> str:
    """Match the Selection panel's Reference extraction from ``item_uid``."""
    dash = item_uid.find("-")
    return item_uid[:dash] if dash > 0 else item_uid


def pick_list_rows(job: Job, plan: Plan) -> list[list[str]]:
    """One row per placed box, sorted by stop order (1 to n)."""
    types_by_uid = {item.uid: item.type for item in job.items}
    types_by_sku = {item.type.sku: item.type for item in job.items}
    ordered = sorted(
        plan.placements,
        key=lambda p: (p.stop.order, p.stop.place, p.seq),
    )
    rows: list[list[str]] = []
    for row_num, p in enumerate(ordered, start=1):
        item_type = types_by_uid.get(p.item_uid) or types_by_sku.get(p.sku)
        stackability = ""
        if item_type is not None:
            stackability = "Stackable" if is_stackable(item_type) else "Non-Stackable"
        rows.append([
            str(row_num),
            f"{p.stop.order}. {p.stop.place}",
            _extract_reference(p.item_uid),
            p.sku,
            f"{_fmt_cm(p.dims.l)}×{_fmt_cm(p.dims.w)}×{_fmt_cm(p.dims.h)}",
            stackability,
        ])
    return rows


def paginate(rows: list[list[str]], size: int = ROWS_PER_PAGE) -> list[list[list[str]]]:
    """Split the pick list into printable pages, never returning none.

    Split out so the pagination can be tested directly. Counting pages by
    scanning the finished PDF tests matplotlib's object compression, not this.
    """
    if size < 1:
        raise ValueError("page size must be at least 1")
    if not rows:
        return [[]]
    return [rows[start : start + size] for start in range(0, len(rows), size)]


def _prepare(out: Path | BinaryIO) -> Path | BinaryIO:
    """Both writers take a path or a buffer; only a path needs a directory."""
    if isinstance(out, Path):
        out.parent.mkdir(parents=True, exist_ok=True)
    return out


def loading_plan_pdf(job: Job, plan: Plan, out: Path | BinaryIO) -> Path | BinaryIO:
    """Write the whole document to a path or an open binary stream."""
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.backends.backend_pdf import PdfPages
    from matplotlib.patches import Patch

    matplotlib.rcParams["font.family"] = ["Segoe UI", "DejaVu Sans"]

    # Late import: tools.view owns the drawing, and duplicating it here would
    # give the printed plan and the screen plan two ways to disagree.
    from tools.view import _draw_cog, _draw_panel

    _prepare(out)
    metrics = plan.metrics
    inner = job.vehicle.inner
    rows = pick_list_rows(job, plan)
    pages = paginate(rows)
    total_pages = 1 + len(pages)

    with PdfPages(out) as pdf:
        # --- page 1: executive overview & schematics -------------------
        figure = plt.figure(figsize=(8.27, 11.69), facecolor=_PAGE_BG)
        _draw_header(figure, f"LOADING PLAN — {plan.job_id}", 1, total_pages)

        if metrics is not None:
            _draw_kpis(figure, metrics)

        # Compute equal-aspect diagram heights and cap width so short vehicles
        # still leave clean space for the stop breakdown below.
        panel_w = 0.78
        raw_side_h = panel_w * _PAGE_ASPECT * (1.10 * inner.h) / (1.04 * inner.l)
        raw_top_h = panel_w * _PAGE_ASPECT * (1.10 * inner.w) / (1.04 * inner.l)
        if raw_side_h + raw_top_h > 0.40:
            scale = 0.40 / (raw_side_h + raw_top_h)
            panel_w *= scale
            raw_side_h *= scale
            raw_top_h *= scale

        card_pad_top = 0.036
        card_pad_bottom = 0.044
        side_card_h = raw_side_h + card_pad_top + card_pad_bottom
        top_card_h = raw_top_h + card_pad_top + card_pad_bottom
        top_anchor = 0.804 if metrics is not None else 0.896
        side_card_y = top_anchor - side_card_h
        top_card_y = side_card_y - 0.016 - top_card_h

        _draw_card(figure, 0.055, side_card_y, 0.89, side_card_h)
        _draw_card(figure, 0.055, top_card_y, 0.89, top_card_h)

        axes_x = 0.055 + (0.89 - panel_w) / 2 + 0.018
        side = figure.add_axes((axes_x, side_card_y + card_pad_bottom, panel_w, raw_side_h))
        top = figure.add_axes((axes_x, top_card_y + card_pad_bottom, panel_w, raw_top_h))
        side.set_zorder(2)
        top.set_zorder(2)
        _draw_panel(
            side, job, plan, "x", "z", "sku",
            unit="cm", uppercase_labels=True, premium=True,
        )
        _draw_panel(
            top, job, plan, "x", "y", "sku",
            unit="cm", uppercase_labels=True, premium=True,
        )
        _draw_cog(side, job, plan, "z", uppercase_labels=True, premium=True)
        _draw_cog(top, job, plan, "y", uppercase_labels=True, premium=True)
        side.set_title(
            "SIDE ELEVATION", loc="left", fontsize=7.5, fontweight="bold",
            color=_INK_DARK, pad=10,
        )
        top.set_title(
            "TOP VIEW", loc="left", fontsize=7.5, fontweight="bold",
            color=_INK_DARK, pad=10,
        )

        stops = sorted(
            {p.stop for p in plan.placements},
            key=lambda s: (s.order, s.place),
        )
        if len(stops) > 1:
            side.legend(
                handles=[
                    Patch(
                        facecolor=stop_style(s)[0],
                        hatch=stop_style(s)[1] or None,
                        edgecolor="#FFFFFF",
                        label=f"{s.order}. {s.place}",
                    )
                    for s in stops
                ],
                loc="lower right",
                bbox_to_anchor=(1.0, 1.03),
                frameon=False,
                fontsize=7.2,
                labelcolor=_INK_BODY,
                ncols=len(stops),
                handlelength=1.1,
                handleheight=0.9,
                columnspacing=1.4,
            )

        _draw_breakdown(figure, job, plan, top_card_y - 0.016)
        _draw_footer(figure, 1, total_pages)
        pdf.savefig(figure)
        plt.close(figure)

        # --- pick list pages -------------------------------------------
        headers = ["#", "STOP", "REFERENCE", "SKU", "SIZE CM", "STACKABILITY"]

        start = 0
        for page_index, page in enumerate(pages, start=2):
            figure = plt.figure(figsize=(8.27, 11.69), facecolor=_PAGE_BG)
            subtitle = (
                f"BOXES {start + 1}–{start + len(page)} OF {len(rows)}"
                if page else "NOTHING WAS PLACED"
            )
            _draw_header(
                figure,
                f"PICK LIST — {plan.job_id}",
                page_index,
                total_pages,
                right_eyebrow=subtitle,
            )
            start += len(page)

            _draw_card(figure, 0.055, 0.055, 0.89, 0.842)
            axes = figure.add_axes((0.068, 0.068, 0.864, 0.816))
            axes.set_zorder(2)
            axes.axis("off")
            if page:
                table = axes.table(
                    cellText=page, colLabels=headers, loc="upper center",
                    cellLoc="left", colLoc="left",
                    colWidths=[0.06, 0.18, 0.20, 0.20, 0.18, 0.18],
                )
                table.auto_set_font_size(False)
                table.set_fontsize(7.6)
                table.scale(1, 1.75)
                figure.canvas.draw()
                divider_ys: set[float] = set()
                for (row, col), cell in table.get_celld().items():
                    cell.visible_edges = "closed"
                    cell.PAD = 0.08
                    if row == 0:
                        cell.set_edgecolor(_HEADER_BG)
                        cell.set_facecolor(_HEADER_BG)
                        cell.set_linewidth(0.6)
                        cell.set_text_props(
                            color="#FFFFFF", fontsize=7.2, fontweight="bold",
                        )
                    else:
                        cell.set_edgecolor("none")
                        cell.set_linewidth(0.0)
                        cell.set_facecolor("#FFFFFF" if row % 2 == 1 else "#F8FAFC")
                        divider_ys.add(round(cell.get_y(), 6))
                        text_value = cell.get_text().get_text()
                        if col == 0:
                            cell.set_text_props(color=_INK_SUB, fontsize=7.4)
                        elif col in (1, 2):
                            cell.set_text_props(
                                color=_INK_DARK, fontsize=7.6, fontweight="bold",
                            )
                        elif col == 5:
                            is_non_stack = text_value == "Non-Stackable"
                            cell.set_text_props(
                                color="#B45309" if is_non_stack else "#047857",
                                fontsize=7.4,
                                fontweight="bold" if is_non_stack else "normal",
                            )
                        else:
                            cell.set_text_props(color=_INK_BODY, fontsize=7.5)
                for dy in divider_ys:
                    axes.plot(
                        [0.0, 1.0],
                        [dy, dy],
                        transform=axes.transAxes,
                        color=_CARD_BORDER,
                        linewidth=0.5,
                        zorder=4,
                    )
            else:
                axes.text(
                    0.5, 0.5, "NOTHING WAS PLACED",
                    ha="center", va="center", fontsize=10,
                    fontweight="bold", color=_INK_SUB,
                )
            _draw_footer(figure, page_index, total_pages)
            pdf.savefig(figure)
            plt.close(figure)

        info = pdf.infodict()
        info["Title"] = f"LoadZa loading plan {plan.plan_id}"
        info["Subject"] = f"{job.vehicle.name}, {len(plan.placements)} boxes"
        info["Creator"] = "LoadZa"

    return out


def item_list_xlsx(job: Job, plan: Plan, out: Path | BinaryIO) -> Path | BinaryIO:
    """Write the pick list as a spreadsheet, plus a summary sheet."""
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    _prepare(out)
    inner = job.vehicle.inner
    metrics = plan.metrics
    verdict_text, _ = _verdict(job, plan)

    book = Workbook()
    summary = book.active
    summary.title = "Summary"
    facts = [
        ("Job", plan.job_id),
        ("Plan", plan.plan_id),
        ("Vehicle", f"{job.vehicle.name} ({job.vehicle.code})"),
        ("Loading space mm", f"{inner.l} × {inner.w} × {inner.h}"),
        ("Payload limit t", round(job.vehicle.max_payload_g / 1e6, 2)),
        ("Algorithm", plan.algorithm),
        ("Generated", _stamp()),
        ("Checks", verdict_text),
    ]
    if metrics is not None:
        facts += [
            ("Volume utilisation", round(metrics.volume_utilization, 4)),
            ("Payload utilisation", round(metrics.weight_utilization, 4)),
            ("Boxes placed", metrics.placed),
            ("Boxes left behind", metrics.unplaced),
            ("Centre of gravity, lengthwise mm", metrics.cog_longitudinal_mm),
            ("Centre of gravity, sideways mm", metrics.cog_lateral_mm),
            ("Solve time ms", metrics.solve_ms),
        ]
    for row, (label, value) in enumerate(facts, start=1):
        summary.cell(row=row, column=1, value=label).font = Font(bold=True)
        summary.cell(row=row, column=2, value=value)
    summary.column_dimensions["A"].width = 34
    summary.column_dimensions["B"].width = 46

    sheet = book.create_sheet("Pick list")
    headers = [
        "Order", "SKU", "Stop Place", "Stop Order", "Length mm", "Width mm", "Height mm",
        "X mm", "Y mm", "Z mm", "Orientation", "To doors mm",
    ]
    header_fill = PatternFill("solid", fgColor="EFEEEA")
    for column, title in enumerate(headers, start=1):
        cell = sheet.cell(row=1, column=column, value=title)
        cell.font = Font(bold=True)
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="left")
    for row, p in enumerate(plan.placements, start=2):
        values = [
            p.seq, p.sku, p.stop.place, p.stop.order,
            p.dims.l, p.dims.w, p.dims.h,
            p.pos.x, p.pos.y, p.pos.z,
            p.orientation.name,
            inner.l - p.pos.x - p.dims.l,
        ]
        for column, value in enumerate(values, start=1):
            sheet.cell(row=row, column=column, value=value)
    sheet.freeze_panes = "A2"
    for column in range(1, len(headers) + 1):
        sheet.column_dimensions[get_column_letter(column)].width = 13

    if plan.unplaced:
        left = book.create_sheet("Left behind")
        for column, title in enumerate(["Item", "SKU", "Reason"], start=1):
            cell = left.cell(row=1, column=column, value=title)
            cell.font = Font(bold=True)
            cell.fill = header_fill
        for row, u in enumerate(plan.unplaced, start=2):
            left.cell(row=row, column=1, value=u.item_uid)
            left.cell(row=row, column=2, value=u.sku)
            left.cell(row=row, column=3, value=u.reason)
        for column in "ABC":
            left.column_dimensions[column].width = 16

    book.save(out)
    return out


def loading_plan_pdf_bytes(job: Job, plan: Plan) -> bytes:
    buffer = BytesIO()
    loading_plan_pdf(job, plan, buffer)
    return buffer.getvalue()


def item_list_xlsx_bytes(job: Job, plan: Plan) -> bytes:
    buffer = BytesIO()
    item_list_xlsx(job, plan, buffer)
    return buffer.getvalue()
