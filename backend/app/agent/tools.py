from datetime import timedelta
from typing import Any, Dict, List, Optional
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from backend.app.core.security import AuthenticatedUser
from backend.app.ml.inference import predict_project_risk
from backend.app.models.alert import Alert
from backend.app.models.milestone import Milestone
from backend.app.models.project import Project
from backend.app.models.vulnerability import VulnerabilityAssessment
from backend.app.rag.document_service import retrieve_relevant_chunks


def tool_get_project_details(db: Session, identifier: str) -> Optional[Dict[str, Any]]:
    """Retrieve verified structured project record by UUID, code, or name."""
    p = db.scalar(
        select(Project).filter(
            (Project.id == identifier)
            | (Project.project_code.ilike(f"%{identifier}%"))
            | (Project.project_name.ilike(f"%{identifier}%"))
        )
    )
    if not p:
        return None

    milestones = [
        {
            "name": m.milestone_name,
            "planned_date": str(m.planned_date),
            "actual_date": str(m.actual_date) if m.actual_date else None,
            "status": m.status,
            "completion_percentage": m.completion_percentage,
        }
        for m in sorted(p.milestones, key=lambda x: x.order_index)
    ]

    return {
        "id": p.id,
        "code": p.project_code,
        "name": p.project_name,
        "sector": p.sector,
        "department": p.department,
        "agency": p.implementing_agency,
        "region": p.region,
        "status": p.project_status,
        "approved_budget": p.approved_budget,
        "revised_budget": p.revised_budget,
        "actual_expenditure": p.actual_expenditure,
        "financial_progress": p.current_financial_progress,
        "physical_progress": p.current_physical_progress,
        "planned_start": str(p.planned_start_date),
        "expected_completion": str(p.expected_completion_date),
        "actual_completion": str(p.actual_completion_date) if p.actual_completion_date else None,
        "risk_score": p.current_risk_score,
        "risk_level": p.current_risk_level,
        "predicted_delay_days": int(p.predicted_delay_days),
        "forecast_final_cost": p.forecast_final_cost,
        "milestones": milestones,
    }


def tool_list_high_risk_projects(
    db: Session, limit: int = 5, sector: Optional[str] = None
) -> List[Dict[str, Any]]:
    """List projects in HIGH or CRITICAL risk bands ordered by risk score."""
    query = select(Project).filter(Project.current_risk_level.in_(["HIGH", "CRITICAL"]))
    if sector and sector != "ALL":
        query = query.filter(Project.sector == sector)
    projects = db.scalars(query.order_by(desc(Project.current_risk_score)).limit(limit)).all()
    return [
        {
            "id": p.id,
            "code": p.project_code,
            "name": p.project_name,
            "sector": p.sector,
            "risk_score": p.current_risk_score,
            "risk_level": p.current_risk_level,
            "physical_progress": p.current_physical_progress,
            "expenditure": p.actual_expenditure,
            "approved_budget": p.approved_budget,
            "predicted_delay_days": int(p.predicted_delay_days),
            "forecast_final_cost": p.forecast_final_cost,
        }
        for p in projects
    ]


def tool_get_cost_overrun_projects(db: Session, limit: int = 5) -> List[Dict[str, Any]]:
    """Retrieve projects whose forecast final cost exceeds approved budget."""
    projects = db.scalars(
        select(Project)
        .filter(Project.forecast_final_cost > Project.approved_budget)
        .order_by(desc(Project.forecast_final_cost - Project.approved_budget))
        .limit(limit)
    ).all()
    return [
        {
            "id": p.id,
            "code": p.project_code,
            "name": p.project_name,
            "sector": p.sector,
            "approved_budget": p.approved_budget,
            "forecast_final_cost": p.forecast_final_cost,
            "overrun_crores": round(p.forecast_final_cost - p.approved_budget, 2),
            "risk_score": p.current_risk_score,
            "risk_level": p.current_risk_level,
        }
        for p in projects
    ]


def tool_get_overdue_milestones(
    db: Session, project_id: Optional[str] = None, limit: int = 6
) -> List[Dict[str, Any]]:
    """Fetch delayed or missed milestones, optionally scoped to a single project."""
    query = select(Milestone).filter(Milestone.status.in_(["DELAYED", "MISSED"]))
    if project_id:
        query = query.filter(Milestone.project_id == project_id)
    milestones = db.scalars(query.order_by(Milestone.planned_date).limit(limit)).all()
    return [
        {
            "project_id": m.project_id,
            "project_code": m.project.project_code if m.project else "N/A",
            "project_name": m.project.project_name if m.project else "N/A",
            "milestone_name": m.milestone_name,
            "planned_date": str(m.planned_date),
            "status": m.status,
            "completion_percentage": m.completion_percentage,
        }
        for m in milestones
    ]


def tool_get_active_alerts(
    db: Session, project_id: Optional[str] = None, limit: int = 6
) -> List[Dict[str, Any]]:
    """Retrieve active early warning alerts."""
    query = select(Alert).filter(Alert.status.in_(["NEW", "ACKNOWLEDGED"]))
    if project_id:
        query = query.filter(Alert.project_id == project_id)
    alerts = db.scalars(query.order_by(desc(Alert.created_at)).limit(limit)).all()
    return [
        {
            "id": a.id,
            "project_id": a.project_id,
            "project_code": a.project.project_code if a.project else "N/A",
            "project_name": a.project.project_name if a.project else "N/A",
            "title": a.title,
            "severity": a.severity,
            "alert_type": a.alert_type,
            "description": a.description,
            "recommended_action": a.recommended_action,
        }
        for a in alerts
    ]


def tool_get_latest_vulnerability_assessment(
    db: Session, identifier: Optional[str] = None
) -> Optional[Dict[str, Any]]:
    """Retrieve saved project vulnerability assessment with historical comparison."""
    query = select(VulnerabilityAssessment)
    if identifier:
        like_term = f"%{identifier}%"
        query = query.filter(
            (VulnerabilityAssessment.id == identifier)
            | (VulnerabilityAssessment.assessment_code.ilike(like_term))
            | (VulnerabilityAssessment.project_name.ilike(like_term))
            | (VulnerabilityAssessment.linked_project_id == identifier)
            | (VulnerabilityAssessment.project_key == identifier)
        )
    va = db.scalar(query.order_by(desc(VulnerabilityAssessment.assessed_at)).limit(1))
    if not va or not va.result:
        return None
    res = va.result

    history_rows = db.scalars(
        select(VulnerabilityAssessment)
        .filter(VulnerabilityAssessment.project_key == va.project_key)
        .order_by(VulnerabilityAssessment.assessment_version.asc())
    ).all()
    history_items = [
        {
            "version": h.assessment_version,
            "assessment_code": h.assessment_code,
            "overall_score": h.result.overall_score,
            "category": h.result.vulnerability_category,
            "assessed_at": str(h.assessed_at),
        }
        for h in history_rows
        if h.result
    ]

    return {
        "id": va.id,
        "assessment_code": va.assessment_code,
        "project_key": va.project_key,
        "linked_project_id": va.linked_project_id,
        "project_name": va.project_name,
        "project_sector": va.project_sector,
        "project_stage": va.project_stage,
        "assessment_version": va.assessment_version,
        "overall_score": res.overall_score,
        "vulnerability_category": res.vulnerability_category,
        "dimension_scores": {
            "cost": res.cost_vulnerability_score,
            "schedule": res.schedule_vulnerability_score,
            "milestone": res.milestone_vulnerability_score,
            "implementation": res.implementation_vulnerability_score,
            "resources_funding": res.resource_funding_vulnerability_score,
        },
        "methodology_label": res.methodology_label,
        "is_preliminary": va.is_preliminary,
        "data_completeness": res.data_completeness,
        "confidence_level": res.confidence_level,
        "previous_score_delta": res.previous_score_delta,
        "trend_direction": res.trend_direction,
        "top_factors": res.top_factors,
        "recommendations": [
            {
                "priority": r.priority,
                "dimension": r.dimension,
                "title": r.title,
                "action": r.action_description,
                "evidence": r.supporting_evidence,
            }
            for r in va.recommendations
        ],
        "history": history_items,
    }


def tool_get_portfolio_summary(db: Session) -> Dict[str, Any]:
    """Return high-level portfolio counts and financial totals."""
    total_projects = db.scalar(select(func.count(Project.id))) or 0
    high_risk = db.scalar(
        select(func.count(Project.id)).filter(Project.current_risk_level.in_(["HIGH", "CRITICAL"]))
    ) or 0
    total_budget = db.scalar(select(func.sum(Project.approved_budget))) or 0.0
    total_exp = db.scalar(select(func.sum(Project.actual_expenditure))) or 0.0
    return {
        "total_projects": int(total_projects),
        "high_critical_risk_projects": int(high_risk),
        "total_approved_budget": round(float(total_budget), 2),
        "total_actual_expenditure": round(float(total_exp), 2),
    }


def tool_run_ml_prediction(
    db: Session,
    project_id: str,
    deadline_extension_days: int = 0,
) -> Optional[Dict[str, Any]]:
    """
    Execute existing ML prediction pipeline on a project without duplicating models.
    Supports baseline prediction and what-if deadline extension scenario analysis.
    """
    p = db.scalar(
        select(Project).filter((Project.id == project_id) | (Project.project_code == project_id))
    )
    if not p:
        return None

    overdue_count = sum(1 for m in p.milestones if m.status in ("DELAYED", "MISSED"))
    updates = sorted(p.progress_updates, key=lambda x: x.reporting_date)
    recent_prog_delta = 4.0
    recent_exp_delta = 4.5
    if len(updates) >= 3:
        recent_prog_delta = max(0.1, updates[-1].actual_progress - updates[-3].actual_progress)
        recent_exp_delta = max(0.1, updates[-1].cumulative_expenditure - updates[-3].cumulative_expenditure)
    planned_prog = updates[-1].planned_progress if updates else min(100.0, p.current_physical_progress + 5.0)

    p_dict = {
        "approved_budget": p.approved_budget,
        "revised_budget": p.revised_budget,
        "actual_expenditure": p.actual_expenditure,
        "planned_start_date": p.planned_start_date,
        "expected_completion_date": p.expected_completion_date,
        "sector": p.sector,
        "region": p.region,
    }
    baseline = predict_project_risk(
        project_dict=p_dict,
        planned_progress=planned_prog,
        actual_progress=p.current_physical_progress,
        overdue_milestones_count=overdue_count,
        max_milestone_delay_days=60 if overdue_count > 0 else 0,
        recent_prog_delta_3m=recent_prog_delta,
        recent_exp_delta_3m=recent_exp_delta,
    )

    result: Dict[str, Any] = {
        "project_id": p.id,
        "project_code": p.project_code,
        "project_name": p.project_name,
        "baseline": baseline,
        "what_if_scenario": None,
    }

    if deadline_extension_days and deadline_extension_days != 0:
        sim_dict = dict(p_dict)
        sim_dict["expected_completion_date"] = p.expected_completion_date + timedelta(
            days=deadline_extension_days
        )
        simulated = predict_project_risk(
            project_dict=sim_dict,
            planned_progress=planned_prog,
            actual_progress=p.current_physical_progress,
            overdue_milestones_count=overdue_count,
            max_milestone_delay_days=60 if overdue_count > 0 else 0,
            recent_prog_delta_3m=recent_prog_delta,
            recent_exp_delta_3m=recent_exp_delta,
        )
        result["what_if_scenario"] = {
            "extension_days": deadline_extension_days,
            "simulated_completion_date": str(sim_dict["expected_completion_date"]),
            "simulated": simulated,
            "risk_score_delta": round(simulated["risk_score"] - baseline["risk_score"], 1),
            "delay_prob_delta": round(
                simulated["delay_probability"] - baseline["delay_probability"], 3
            ),
        }

    return result


def tool_search_documents(
    query: str,
    user: Optional[AuthenticatedUser],
    project_id: Optional[str] = None,
    top_k: Optional[int] = None,
) -> Dict[str, Any]:
    """Execute authorized FAISS similarity search over uploaded project documents."""
    return retrieve_relevant_chunks(
        query=query,
        user=user,
        project_id=project_id,
        top_k=top_k,
    )


def tool_find_comparable_risk_projects(
    db: Session, sector: str, target_score: float, limit: int = 4
) -> List[Dict[str, Any]]:
    """Find PAIMANA portfolio projects in the same sector or with comparable risk levels."""
    projects = db.scalars(select(Project).filter(Project.sector == sector)).all()
    if not projects:
        projects = db.scalars(select(Project)).all()
    sorted_projs = sorted(projects, key=lambda p: abs(float(p.current_risk_score) - target_score))
    return [
        {
            "id": p.id,
            "code": p.project_code,
            "name": p.project_name,
            "sector": p.sector,
            "region": p.region,
            "risk_score": p.current_risk_score,
            "risk_level": p.current_risk_level,
            "predicted_delay_days": int(p.predicted_delay_days),
        }
        for p in sorted_projs[:limit]
    ]
