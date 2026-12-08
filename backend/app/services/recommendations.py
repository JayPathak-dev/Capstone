import json
from typing import Any, Dict, List
from backend.app.core.config import settings


def generate_structured_recommendations(
    inputs: Dict[str, Any],
    dimension_scores: Dict[str, float],
    top_factors: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """
    Generate deterministic, evidence-backed preventive and corrective recommendations
    mapped directly to identified vulnerability drivers and submitted project facts.
    """
    recs: List[Dict[str, Any]] = []
    seen_titles = set()

    def _add(
        priority: str,
        dimension: str,
        title: str,
        action_description: str,
        trigger_factor: str,
        supporting_evidence: str,
    ):
        if title in seen_titles:
            return
        seen_titles.add(title)
        recs.append(
            {
                "priority": priority,
                "dimension": dimension,
                "title": title,
                "action_description": action_description,
                "trigger_factor": trigger_factor,
                "supporting_evidence": supporting_evidence,
            }
        )

    approved = inputs.get("approved_budget")
    revised = inputs.get("revised_budget")
    expenditure = inputs.get("expenditure_to_date")
    actual_prog = inputs.get("actual_physical_progress")
    planned_prog = inputs.get("planned_physical_progress")
    fin_prog = inputs.get("financial_progress")

    effective_budget = revised or approved
    burn_pct = None
    if effective_budget and effective_budget > 0 and expenditure is not None:
        burn_pct = (expenditure / effective_budget) * 100.0
    elif fin_prog is not None:
        burn_pct = fin_prog

    # 1. Financial vs Physical reconciliation
    if burn_pct is not None and actual_prog is not None and (burn_pct - actual_prog) >= 12.0:
        gap = burn_pct - actual_prog
        _add(
            priority="CRITICAL" if gap >= 25.0 else "HIGH",
            dimension="Cost",
            title="Financial and Physical Progress Reconciliation Audit",
            action_description=(
                "Conduct an independent engineering and voucher reconciliation before releasing further "
                "payment tranches; align certified work measurements with cumulative expenditure."
            ),
            trigger_factor="Expenditure-to-Physical Divergence",
            supporting_evidence=(
                f"Financial utilization ({burn_pct:.1f}%) exceeds actual physical progress ({actual_prog:.1f}%) "
                f"by {gap:.1f} percentage points."
            ),
        )

    # 2. Physical progress lag
    if planned_prog is not None and actual_prog is not None and (planned_prog - actual_prog) >= 10.0:
        lag = planned_prog - actual_prog
        _add(
            priority="CRITICAL" if lag >= 25.0 else "HIGH",
            dimension="Schedule",
            title="Schedule Catch-Up & Work-Front Acceleration Plan",
            action_description=(
                "Re-sequence critical-path packages, deploy parallel work fronts, and establish weekly "
                "milestones with the implementing agency to arrest schedule slippage."
            ),
            trigger_factor="Physical Execution Deficit",
            supporting_evidence=(
                f"Actual physical progress ({actual_prog:.1f}%) trails planned target ({planned_prog:.1f}%) "
                f"by {lag:.1f} percentage points."
            ),
        )

    # 3. Overdue milestones
    delayed_ms = inputs.get("delayed_milestones_count")
    if delayed_ms is not None and delayed_ms >= 1:
        _add(
            priority="CRITICAL" if delayed_ms >= 3 else "HIGH",
            dimension="Milestone",
            title="Milestone Recovery & Critical-Path Remediation Plan",
            action_description=(
                "Issue a formal milestone recovery schedule requiring contractor commitment dates for each "
                "overdue deliverable and link escalation review to upcoming milestone gates."
            ),
            trigger_factor="Overdue Milestones",
            supporting_evidence=f"{delayed_ms} project milestone(s) reported as delayed.",
        )

    # 4. Budget revisions / cost escalation
    prev_revs = inputs.get("previous_budget_revisions")
    if (revised and approved and revised > approved * 1.05) or (prev_revs is not None and prev_revs >= 1):
        rev_info = (
            f"Revised budget ₹{revised:,.1f} Cr vs approved ₹{approved:,.1f} Cr"
            if (revised and approved)
            else f"{prev_revs} prior budget revision(s) recorded"
        )
        _add(
            priority="HIGH",
            dimension="Cost",
            title="Cost Control & Scope Freeze Governance Review",
            action_description=(
                "Enforce change-order controls, audit unit-rate escalations, and institute value-engineering "
                "reviews for remaining work packages to prevent further budget revisions."
            ),
            trigger_factor="Budget Revision History",
            supporting_evidence=rev_info,
        )

    # 5. Land acquisition
    land_status = inputs.get("land_acquisition_status")
    if land_status in ("In Progress (25-75%)", "Pending / Early Stage (<25%)", "Disputed / Stalled"):
        _add(
            priority="CRITICAL" if land_status == "Disputed / Stalled" else "HIGH",
            dimension="Implementation",
            title="Review Land Handover & Right-of-Way Dependencies",
            action_description=(
                "Coordinate with district revenue authorities to resolve pending land parcels, prioritize "
                "encumbrance-free stretches for immediate mobilization, and ring-fence disputed corridors."
            ),
            trigger_factor="Land Acquisition Constraint",
            supporting_evidence=f"Land acquisition status reported as '{land_status}'.",
        )

    # 6. Environmental & regulatory clearances
    env_status = inputs.get("environmental_clearance_status")
    reg_status = inputs.get("regulatory_approval_status")
    if env_status in ("Applied / Under Review", "Conditional / Pending Compliance", "Not Initiated") or reg_status in (
        "Partial Approvals",
        "Pending Key Clearances",
        "Delayed / Stalled",
    ):
        _add(
            priority="HIGH",
            dimension="Implementation",
            title="Statutory & Environmental Clearance Expedite Protocol",
            action_description=(
                "Assign a nodal officer to track pending statutory/environmental dossiers, submit compliance "
                "clarifications proactively, and gate civil award commitments on clearance milestones."
            ),
            trigger_factor="Pending Clearances & Approvals",
            supporting_evidence=(
                f"Environmental clearance: '{env_status or 'Not specified'}'; "
                f"Regulatory approvals: '{reg_status or 'Not specified'}'."
            ),
        )

    # 7. Contractor availability
    contractor = inputs.get("contractor_availability")
    if contractor in ("Tender Stage", "Poor / Underperforming", "Unavailable / Terminated"):
        _add(
            priority="CRITICAL" if contractor == "Unavailable / Terminated" else "HIGH",
            dimension="Implementation",
            title="Contractor Mobilization & Resource Planning Review",
            action_description=(
                "Conduct contractor capacity verification, enforce performance cure notices or re-tendering "
                "contingencies, and track equipment/manpower deployment against mobilization schedules."
            ),
            trigger_factor="Contractor Mobilization Risk",
            supporting_evidence=f"Contractor availability reported as '{contractor}'.",
        )

    # 8. Material, labour, equipment & supply chain
    material = inputs.get("material_availability")
    supply = inputs.get("supply_chain_dependencies")
    labour = inputs.get("labour_availability")
    equipment = inputs.get("equipment_availability")

    if material in ("Moderate Constraints", "Severe Shortage") or supply in ("High", "Critical"):
        _add(
            priority="HIGH" if (material == "Severe Shortage" or supply == "Critical") else "MEDIUM",
            dimension="Resources & Funding",
            title="Supply-Chain Contingency & Strategic Procurement Planning",
            action_description=(
                "Diversify approved vendor empanelment, establish buffer stocks for long-lead construction "
                "materials, and lock framework rate contracts to mitigate bottlenecks."
            ),
            trigger_factor="Material & Supply-Chain Exposure",
            supporting_evidence=(
                f"Material availability: '{material or 'Not specified'}'; "
                f"Supply-chain dependency: '{supply or 'Not specified'}'."
            ),
        )

    if labour in ("Moderate Shortage", "Severe Shortage") or equipment in ("Partial / Aging", "Severe Shortage"):
        _add(
            priority="HIGH" if ("Severe Shortage" in (labour or "", equipment or "")) else "MEDIUM",
            dimension="Resources & Funding",
            title="Workforce & Plant Equipment Mobilization Audit",
            action_description=(
                "Require site-level skilled trade rostering and verified plant/machinery availability logs "
                "prior to commencing parallel construction packages."
            ),
            trigger_factor="Labour / Equipment Resource Gap",
            supporting_evidence=(
                f"Labour availability: '{labour or 'Not specified'}'; "
                f"Equipment availability: '{equipment or 'Not specified'}'."
            ),
        )

    # 9. Funding availability
    funding_status = inputs.get("funding_availability_status")
    if funding_status in ("Partially Approved", "Pending Sanction", "Constrained / Delayed Release"):
        _add(
            priority="CRITICAL" if funding_status == "Constrained / Delayed Release" else "HIGH",
            dimension="Resources & Funding",
            title="Funding Tranche & Cash-Flow Continuity Stabilization",
            action_description=(
                "Align quarterly physical work commitments with confirmed budgetary releases and resolve "
                "pending sanction conditions with the finance division to prevent contractor payment holds."
            ),
            trigger_factor="Funding Availability Constraint",
            supporting_evidence=f"Funding availability status reported as '{funding_status}'.",
        )

    # 10. Weather & natural disaster exposure
    weather = inputs.get("weather_exposure")
    disaster = inputs.get("natural_disaster_exposure")
    if weather in ("High", "Severe") or disaster in ("High", "Severe"):
        _add(
            priority="HIGH" if (weather == "Severe" or disaster == "Severe") else "MEDIUM",
            dimension="External Risk",
            title="Weather-Adjusted Scheduling & Resilience Buffers",
            action_description=(
                "Front-load earthworks and foundation activities into dry weather windows, incorporate "
                "monsoon/seasonal float buffers into milestone dates, and pre-stage site drainage protections."
            ),
            trigger_factor="Weather & Hazard Exposure",
            supporting_evidence=(
                f"Weather exposure: '{weather or 'Not specified'}'; "
                f"Natural disaster exposure: '{disaster or 'Not specified'}'."
            ),
        )

    # 11. Utility relocation & interdepartmental dependencies
    util = inputs.get("utility_relocation_requirements")
    interdept = inputs.get("interdepartmental_dependencies")
    if util in ("Moderate", "Extensive / Unresolved") or interdept in ("High", "Critical Bottleneck"):
        _add(
            priority="HIGH" if (util == "Extensive / Unresolved" or interdept == "Critical Bottleneck") else "MEDIUM",
            dimension="Implementation",
            title="Inter-Departmental Utility Shifting Coordination Taskforce",
            action_description=(
                "Establish joint bi-weekly clearance meetings across power, water, telecom, and municipal "
                "utilities with time-bound shifting SLAs prior to civil excavation."
            ),
            trigger_factor="Utility & Inter-Agency Dependencies",
            supporting_evidence=(
                f"Utility relocation: '{util or 'Not specified'}'; "
                f"Interdepartmental dependencies: '{interdept or 'Not specified'}'."
            ),
        )

    # 12. Inflation exposure
    inflation = inputs.get("inflation_material_price_exposure")
    if inflation in ("High", "Severe"):
        _add(
            priority="MEDIUM",
            dimension="Cost",
            title="Inflation Sensitivity & Escalation Clause Monitoring",
            action_description=(
                "Monitor key commodity price indices (steel, bitumen, cement) monthly and stress-test "
                "remaining cost estimates under sensitivity scenarios."
            ),
            trigger_factor="Inflation & Price Exposure",
            supporting_evidence=f"Inflation & material price exposure reported as '{inflation}'.",
        )

    # Default routine governance recommendation if low risk and no specific flags fired
    if not recs:
        _add(
            priority="LOW",
            dimension="Overall Governance",
            title="Maintain Standard Monitoring & Stage-Gate Controls",
            action_description=(
                "Continue routine monthly physical/financial progress reporting and verify upcoming milestone "
                "readiness two weeks prior to scheduled target dates."
            ),
            trigger_factor="Baseline Risk Profile",
            supporting_evidence="Submitted parameters indicate low structural vulnerability across assessed dimensions.",
        )

    # Sort by priority rank
    priority_order = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3}
    recs.sort(key=lambda r: priority_order.get(r["priority"], 4))
    return recs[:8]


def contextualize_recommendations(
    project_name: str,
    project_stage: str,
    overall_score: float,
    vulnerability_category: str,
    recommendations: List[Dict[str, Any]],
    is_preliminary: bool,
) -> List[Dict[str, Any]]:
    """
    Use LLM (when configured) or strict evidence-grounded contextualizer to explain
    supported recommendations without inventing facts or guaranteeing outcomes.
    """
    if not recommendations:
        return recommendations

    # Optional external LLM enrichment when explicitly configured with key
    if settings.LLM_PROVIDER == "gemini" and settings.GEMINI_API_KEY:
        try:
            import httpx

            prompt_payload = {
                "project_name": project_name,
                "project_stage": project_stage,
                "overall_score": overall_score,
                "vulnerability_category": vulnerability_category,
                "is_preliminary": is_preliminary,
                "recommendations": [
                    {
                        "title": r["title"],
                        "dimension": r["dimension"],
                        "supporting_evidence": r["supporting_evidence"],
                    }
                    for r in recommendations
                ],
            }
            system_msg = (
                "You are a government infrastructure risk advisor. For each recommendation in the JSON input, "
                "write a 1-2 sentence contextual explanation grounded strictly in the provided supporting_evidence. "
                "Do NOT invent any numbers, agencies, or facts, and NEVER claim a recommendation guarantees success. "
                "Return a JSON array of strings matching the exact order and length of recommendations."
            )
            url = (
                f"https://generativelanguage.googleapis.com/v1beta/models/"
                f"{settings.LLM_MODEL_NAME}:generateContent?key={settings.GEMINI_API_KEY}"
            )
            resp = httpx.post(
                url,
                json={
                    "contents": [
                        {
                            "parts": [
                                {"text": f"{system_msg}\n\nInput:\n{json.dumps(prompt_payload)}"}
                            ]
                        }
                    ]
                },
                timeout=6.0,
            )
            if resp.status_code == 200:
                text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                parsed = json.loads(text.strip().removeprefix("```json").removesuffix("```").strip())
                if isinstance(parsed, list) and len(parsed) == len(recommendations):
                    for rec, ctx in zip(recommendations, parsed):
                        rec["llm_contextualization"] = str(ctx)
                    return recommendations
        except Exception:
            pass

    # Grounded deterministic contextualization (zero invented facts, explicit caveat)
    stage_note = (
        "Because this is a preliminary pre-execution stage assessment, addressing this early helps shape tender and sanction readiness"
        if is_preliminary
        else "Targeted execution follow-up on this factor directly addresses an active vulnerability driver"
    )
    for rec in recommendations:
        rec["llm_contextualization"] = (
            f"Contextual guidance ({project_stage} stage, {vulnerability_category} risk at {overall_score:.1f}/100): "
            f"{stage_note}. Grounded in: {rec['supporting_evidence']} "
            f"Note: Recommended controls mitigate identified risk exposure but do not guarantee outcomes."
        )
    return recommendations
