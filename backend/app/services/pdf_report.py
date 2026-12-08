import zlib
from typing import Any, Dict, List


def _pdf_escape(text: str) -> str:
    """Escape characters for PDF literal strings and normalize non-ASCII safely."""
    safe = (
        str(text)
        .replace("₹", "INR ")
        .replace("—", "-")
        .replace("–", "-")
        .replace("’", "'")
        .replace("“", '"')
        .replace("”", '"')
        .replace("≥", ">=")
        .replace("≤", "<=")
    )
    safe = safe.encode("latin-1", errors="replace").decode("latin-1")
    return safe.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _wrap_text(text: str, max_chars: int = 86) -> List[str]:
    words = str(text or "").split()
    if not words:
        return [""]
    lines: List[str] = []
    current = words[0]
    for w in words[1:]:
        if len(current) + 1 + len(w) <= max_chars:
            current += " " + w
        else:
            lines.append(current)
            current = w
    lines.append(current)
    return lines


class _PDFCanvasBuilder:
    """Lightweight pure-Python multi-page PDF 1.4 generator with FlateDecode streams."""

    def __init__(self, width: float = 595.28, height: float = 841.89):
        self.width = width
        self.height = height
        self.margin_x = 42.0
        self.top_y = height - 48.0
        self.bottom_y = 52.0
        self.pages: List[List[str]] = []
        self.y = self.top_y
        self.new_page()

    def new_page(self):
        self.pages.append([])
        self.y = self.top_y

    def ensure_space(self, needed: float):
        if self.y - needed < self.bottom_y:
            self.new_page()

    def _cmd(self, s: str):
        self.pages[-1].append(s)

    def draw_rect(self, x: float, y: float, w: float, h: float, fill_rgb=(0.95, 0.96, 0.98), stroke_rgb=None):
        cmds = ["q"]
        cmds.append(f"{fill_rgb[0]:.3f} {fill_rgb[1]:.3f} {fill_rgb[2]:.3f} rg")
        if stroke_rgb:
            cmds.append(f"{stroke_rgb[0]:.3f} {stroke_rgb[1]:.3f} {stroke_rgb[2]:.3f} RG 0.7 w")
            cmds.append(f"{x:.2f} {y:.2f} {w:.2f} {h:.2f} re B")
        else:
            cmds.append(f"{x:.2f} {y:.2f} {w:.2f} {h:.2f} re f")
        cmds.append("Q")
        self._cmd("\n".join(cmds))

    def draw_text(
        self,
        x: float,
        y: float,
        text: str,
        size: float = 10.0,
        font: str = "F1",
        rgb=(0.1, 0.14, 0.2),
    ):
        escaped = _pdf_escape(text)
        self._cmd(
            f"BT /{font} {size:.1f} Tf {rgb[0]:.3f} {rgb[1]:.3f} {rgb[2]:.3f} rg "
            f"1 0 0 1 {x:.2f} {y:.2f} Tm ({escaped}) Tj ET"
        )

    def draw_line(self, x1: float, y1: float, x2: float, y2: float, rgb=(0.82, 0.85, 0.9), width: float = 0.6):
        self._cmd(
            f"q {rgb[0]:.3f} {rgb[1]:.3f} {rgb[2]:.3f} RG {width:.2f} w "
            f"{x1:.2f} {y1:.2f} m {x2:.2f} {y2:.2f} l S Q"
        )

    def add_section_heading(self, title: str):
        self.ensure_space(34)
        self.y -= 8
        self.draw_text(self.margin_x, self.y, title.upper(), size=10.5, font="F2", rgb=(0.05, 0.35, 0.42))
        self.y -= 5
        self.draw_line(self.margin_x, self.y, self.width - self.margin_x, self.y, rgb=(0.05, 0.58, 0.55), width=1.0)
        self.y -= 14

    def add_paragraph(self, text: str, size: float = 9.5, font: str = "F1", rgb=(0.18, 0.22, 0.3), max_chars: int = 92, indent: float = 0.0):
        lines = _wrap_text(text, max_chars=max_chars)
        for line in lines:
            self.ensure_space(14)
            self.draw_text(self.margin_x + indent, self.y, line, size=size, font=font, rgb=rgb)
            self.y -= (size + 4.0)

    def build(self, footer_label: str) -> bytes:
        total_pages = len(self.pages)
        # Add page footers before finalizing
        for idx, page_cmds in enumerate(self.pages, start=1):
            page_cmds.append(
                f"q 0.82 0.85 0.90 RG 0.6 w {self.margin_x:.2f} 34.0 m {self.width - self.margin_x:.2f} 34.0 l S Q"
            )
            page_cmds.append(
                f"BT /F1 8.0 Tf 0.45 0.50 0.58 rg 1 0 0 1 {self.margin_x:.2f} 22.0 Tm "
                f"({_pdf_escape(footer_label)}) Tj ET"
            )
            page_cmds.append(
                f"BT /F1 8.0 Tf 0.45 0.50 0.58 rg 1 0 0 1 {self.width - self.margin_x - 55:.2f} 22.0 Tm "
                f"(Page {idx} of {total_pages}) Tj ET"
            )

        objects: List[bytes] = []

        # 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold, 5: F3 Courier
        objects.append(b"<< /Type /Catalog /Pages 2 0 R >>")
        page_obj_nums = []
        next_obj_num = 6
        content_streams: List[tuple[int, bytes]] = []

        for page_cmds in self.pages:
            content_num = next_obj_num
            page_num = next_obj_num + 1
            next_obj_num += 2
            raw_stream = "\n".join(page_cmds).encode("latin-1", errors="replace")
            compressed = zlib.compress(raw_stream)
            content_streams.append((content_num, compressed))
            page_obj_nums.append((page_num, content_num))

        kids_str = " ".join(f"{p_num} 0 R" for p_num, _ in page_obj_nums)
        objects.append(f"<< /Type /Pages /Kids [{kids_str}] /Count {len(page_obj_nums)} >>".encode("ascii"))
        objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>")
        objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>")
        objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>")

        for (page_num, content_num), (_, compressed) in zip(page_obj_nums, content_streams):
            stream_obj = (
                f"<< /Length {len(compressed)} /Filter /FlateDecode >>\nstream\n".encode("ascii")
                + compressed
                + b"\nendstream"
            )
            objects.append(stream_obj)
            page_obj = (
                f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {self.width:.2f} {self.height:.2f}] "
                f"/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> "
                f"/Contents {content_num} 0 R >>"
            ).encode("ascii")
            objects.append(page_obj)

        output = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
        offsets = [0]
        for obj_idx, obj_bytes in enumerate(objects, start=1):
            offsets.append(len(output))
            output.extend(f"{obj_idx} 0 obj\n".encode("ascii"))
            output.extend(obj_bytes)
            output.extend(b"\nendobj\n")

        xref_pos = len(output)
        output.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
        output.extend(b"0000000000 65535 f \n")
        for off in offsets[1:]:
            output.extend(f"{off:010d} 00000 n \n".encode("ascii"))

        output.extend(
            f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
        )
        return bytes(output)


def _category_rgb(category: str):
    return {
        "LOW": (0.06, 0.58, 0.41),
        "MODERATE": (0.85, 0.55, 0.05),
        "HIGH": (0.90, 0.35, 0.08),
        "CRITICAL": (0.82, 0.14, 0.22),
    }.get(category, (0.2, 0.3, 0.45))


def generate_vulnerability_pdf_report(assessment_data: Dict[str, Any]) -> bytes:
    """Generate an executive, audit-ready PDF vulnerability assessment report."""
    pdf = _PDFCanvasBuilder()
    cat = assessment_data["vulnerability_category"]
    cat_rgb = _category_rgb(cat)

    # Top Header Banner
    pdf.draw_rect(0, pdf.height - 86, pdf.width, 86, fill_rgb=(0.04, 0.09, 0.18))
    pdf.draw_text(pdf.margin_x, pdf.height - 32, "PAIMANA INFRASTRUCTURE INTELLIGENCE PLATFORM (SIH26103)", size=11, font="F2", rgb=(0.25, 0.85, 0.78))
    pdf.draw_text(pdf.margin_x, pdf.height - 52, "Project Vulnerability Assessment & Explainable Risk Report", size=15, font="F2", rgb=(1.0, 1.0, 1.0))
    pdf.draw_text(
        pdf.margin_x,
        pdf.height - 70,
        f"Assessment ID: {assessment_data['assessment_code']}   |   Version: v{assessment_data['assessment_version']}   |   Assessed: {str(assessment_data['assessed_at'])[:19]} UTC",
        size=8.5,
        font="F1",
        rgb=(0.75, 0.82, 0.90),
    )

    pdf.y = pdf.height - 108

    # Executive Summary Box
    pdf.draw_rect(pdf.margin_x, pdf.y - 78, pdf.width - 2 * pdf.margin_x, 82, fill_rgb=(0.96, 0.97, 0.99), stroke_rgb=(0.82, 0.86, 0.92))
    pdf.draw_text(pdf.margin_x + 12, pdf.y - 16, assessment_data["project_name"][:68], size=12, font="F2", rgb=(0.08, 0.12, 0.20))
    pdf.draw_text(
        pdf.margin_x + 12,
        pdf.y - 32,
        f"Sector: {assessment_data['project_sector']}  |  Stage: {assessment_data['project_stage']}  |  Agency: {assessment_data.get('implementing_agency') or 'Not specified'}",
        size=9,
        font="F1",
        rgb=(0.30, 0.36, 0.45),
    )
    pdf.draw_text(
        pdf.margin_x + 12,
        pdf.y - 48,
        f"Method: {assessment_data['methodology_label']} ({assessment_data['model_version']})",
        size=8.5,
        font="F1",
        rgb=(0.30, 0.36, 0.45),
    )
    pdf.draw_text(
        pdf.margin_x + 12,
        pdf.y - 64,
        f"Data Completeness: {assessment_data['data_completeness']:.1f}%  |  Reliability: {assessment_data['confidence_level']}  |  Assessed By: {assessment_data['assessed_by']}",
        size=8.5,
        font="F1",
        rgb=(0.30, 0.36, 0.45),
    )

    # Score badge on right side of summary box
    badge_x = pdf.width - pdf.margin_x - 108
    pdf.draw_rect(badge_x, pdf.y - 68, 96, 60, fill_rgb=cat_rgb)
    pdf.draw_text(badge_x + 16, pdf.y - 28, f"{assessment_data['overall_score']:.1f}/100", size=14, font="F2", rgb=(1, 1, 1))
    pdf.draw_text(badge_x + 16, pdf.y - 46, f"{cat} RISK", size=9.5, font="F2", rgb=(1, 1, 1))

    pdf.y -= 98

    # Preliminary notice if applicable
    if assessment_data.get("is_preliminary"):
        pdf.draw_rect(pdf.margin_x, pdf.y - 30, pdf.width - 2 * pdf.margin_x, 32, fill_rgb=(1.0, 0.96, 0.88), stroke_rgb=(0.90, 0.65, 0.20))
        pdf.draw_text(
            pdf.margin_x + 10,
            pdf.y - 13,
            "PRELIMINARY ASSESSMENT NOTICE: Generated via transparent rules-based methodology.",
            size=8.5,
            font="F2",
            rgb=(0.60, 0.35, 0.02),
        )
        pdf.draw_text(
            pdf.margin_x + 10,
            pdf.y - 25,
            "ML probabilities are omitted where supervised historical training data does not apply to this stage/input set.",
            size=8.0,
            font="F1",
            rgb=(0.55, 0.32, 0.04),
        )
        pdf.y -= 44

    # Dimension Breakdown
    pdf.add_section_heading("1. Vulnerability Dimension Breakdown (0-100)")
    dims = assessment_data["dimension_scores"]
    dim_rows = [
        ("Cost Vulnerability", dims["cost_vulnerability"]),
        ("Schedule Vulnerability", dims["schedule_vulnerability"]),
        ("Milestone Failure Risk", dims["milestone_vulnerability"]),
        ("Implementation Constraints", dims["implementation_vulnerability"]),
        ("Resources & Funding Risk", dims["resource_funding_vulnerability"]),
    ]
    for label, score in dim_rows:
        pdf.ensure_space(20)
        pdf.draw_text(pdf.margin_x, pdf.y, label, size=9.5, font="F2", rgb=(0.15, 0.20, 0.28))
        bar_x = pdf.margin_x + 175
        bar_w = 260.0
        pdf.draw_rect(bar_x, pdf.y - 2, bar_w, 9, fill_rgb=(0.90, 0.92, 0.95))
        fill_rgb = (0.82, 0.14, 0.22) if score >= 75 else (0.90, 0.35, 0.08) if score >= 50 else (0.85, 0.55, 0.05) if score >= 30 else (0.06, 0.58, 0.41)
        pdf.draw_rect(bar_x, pdf.y - 2, max(2.0, bar_w * min(1.0, score / 100.0)), 9, fill_rgb=fill_rgb)
        pdf.draw_text(bar_x + bar_w + 12, pdf.y, f"{score:.1f} / 100", size=9.0, font="F3", rgb=(0.15, 0.20, 0.28))
        pdf.y -= 18

    # ML Quantitative Estimates (only when available)
    if not assessment_data.get("is_preliminary"):
        pdf.ensure_space(28)
        cost_p = assessment_data.get("cost_overrun_probability")
        del_p = assessment_data.get("schedule_delay_probability")
        ms_p = assessment_data.get("milestone_failure_probability")
        exp_cost = assessment_data.get("expected_final_cost")
        exp_days = assessment_data.get("expected_delay_days")
        pdf.add_paragraph(
            f"ML Forecast Estimates: Cost Overrun Prob = {cost_p * 100:.1f}% (Expected Final Cost: INR {exp_cost:,.2f} Cr) | "
            f"Delay (>60d) Prob = {del_p * 100:.1f}% (Expected Delay: {exp_days} days) | "
            f"Milestone Slippage Prob = {ms_p * 100:.1f}%",
            size=8.8,
            font="F1",
            rgb=(0.10, 0.30, 0.36),
        )

    # Top Contributing Risk Factors
    pdf.add_section_heading("2. Top Contributing Risk Factors & Supporting Evidence")
    for factor in assessment_data.get("top_factors", [])[:5]:
        pdf.ensure_space(40)
        shap_txt = f" | SHAP: {factor['shap_value']:+.4f}" if factor.get("shap_value") is not None else ""
        pdf.draw_text(
            pdf.margin_x,
            pdf.y,
            f"#{factor['rank']} {factor['factor']} [{factor['severity']}] (+{factor['contribution_points']:.1f} pts{shap_txt})",
            size=9.5,
            font="F2",
            rgb=(0.10, 0.14, 0.22),
        )
        pdf.y -= 13
        pdf.add_paragraph(
            f"Submitted Evidence ({factor['submitted_field']} = {factor['submitted_value']}): {factor['evidence']}",
            size=8.8,
            indent=10.0,
            max_chars=88,
        )
        pdf.y -= 2

    # Sector Benchmark (only when valid reference data exists)
    bench = assessment_data.get("sector_benchmark")
    if bench:
        pdf.add_section_heading("3. Sector Portfolio Benchmark Comparison")
        pdf.add_paragraph(
            f"Compared against {bench['sample_size']} recorded PAIMANA projects in '{bench['reference_sector']}': "
            f"Sector Average Risk Score = {bench['sector_avg_risk_score']:.1f}/100 "
            f"(High/Critical Share: {bench['sector_high_risk_share_pct']:.1f}%). "
            f"This project differs by {bench['score_difference_from_sector']:+.1f} points "
            f"(Estimated Sector Percentile: {bench['percentile_estimate']:.0f}th).",
            size=9.0,
        )

    # Recommendations
    pdf.add_section_heading("4. Prioritized Preventive & Corrective Recommendations")
    for idx, rec in enumerate(assessment_data.get("recommendations", []), start=1):
        pdf.ensure_space(44)
        pdf.draw_text(
            pdf.margin_x,
            pdf.y,
            f"{idx}. [{rec['priority']}] {rec['title']} ({rec['dimension']})",
            size=9.5,
            font="F2",
            rgb=(0.08, 0.14, 0.22),
        )
        pdf.y -= 13
        pdf.add_paragraph(f"Action: {rec['action_description']}", size=8.8, indent=10.0, max_chars=88)
        pdf.add_paragraph(f"Evidence: {rec['supporting_evidence']}", size=8.3, indent=10.0, max_chars=90, rgb=(0.35, 0.40, 0.50))
        pdf.y -= 3

    # Data Quality & Calibration Notes
    pdf.add_section_heading("5. Data Quality Warnings & Calibration Governance")
    warnings = assessment_data.get("data_quality_warnings", [])
    if warnings:
        for w in warnings:
            pdf.add_paragraph(f"- {w}", size=8.6, max_chars=90, rgb=(0.55, 0.25, 0.05))
    else:
        pdf.add_paragraph("No material data quality gaps detected in submitted assessment inputs.", size=8.8)

    pdf.add_paragraph(
        f"Calibration Status: {assessment_data.get('calibration_status', '')}",
        size=8.2,
        rgb=(0.35, 0.40, 0.48),
    )

    return pdf.build(
        footer_label=f"PAIMANA Vulnerability Report | {assessment_data['assessment_code']} | Confidential Official Governance Record"
    )
