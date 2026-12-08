import json
import uuid
from datetime import datetime
from typing import Any, Dict, Iterator, List, Optional
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from backend.app.agent.graph import get_assistant_graph, get_retrieval_graph
from backend.app.agent.nodes import (
    _synthesize_deterministic_fallback,
    apply_structured_guarantees,
    build_llm_prompts,
)
from backend.app.agent.ollama_client import check_ollama_status, stream_with_ollama
from backend.app.core.config import settings
from backend.app.core.security import AuthenticatedUser
from backend.app.models.assistant_models import (
    AssistantConversation,
    AssistantMessage,
    RagDocument,
)
from backend.app.models.audit_log import AuditLog
from backend.app.rag.embeddings import EmbeddingService
from backend.app.rag.vector_store import get_vector_store
from backend.app.schemas.assistant import (
    AssistantStatusResponse,
    ChatRequest,
    ChatResponse,
    ConversationDetailOut,
    ConversationMessageOut,
    ConversationSummaryOut,
    DataReference,
    DocumentSource,
    PredictionReference,
    ReferencedProject,
)


def _resolve_user_identity(user: Optional[AuthenticatedUser]) -> tuple[str, str]:
    if user is not None:
        return user.user_id, user.role
    return "anonymous_portfolio", "GUEST_READONLY"


def _prepare_conversation(
    db: Session,
    request: ChatRequest,
    user: Optional[AuthenticatedUser],
) -> tuple[AssistantConversation, List[Dict[str, str]]]:
    user_id, user_role = _resolve_user_identity(user)

    conv: Optional[AssistantConversation] = None
    if request.conversation_id:
        conv = db.get(AssistantConversation, request.conversation_id)
        if conv:
            if user is not None and conv.user_id != user_id and user.role != "ADMIN":
                raise PermissionError("You are not authorized to access this conversation.")
            if user is None and conv.user_id != "anonymous_portfolio":
                raise PermissionError("Authentication required to access a private conversation.")

    if not conv:
        conv_id = request.conversation_id or str(uuid.uuid4())
        title = request.message.strip()[:72] or "New Infrastructure Inquiry"
        conv = AssistantConversation(
            id=conv_id,
            user_id=user_id,
            user_role=user_role,
            title=title,
            project_id=request.project_id,
        )
        db.add(conv)
        db.flush()

    history_turns: List[Dict[str, str]] = [
        {"role": m.role, "content": m.content}
        for m in conv.messages[-8:]
    ]
    if not history_turns and request.history:
        history_turns = [{"role": m.role, "content": m.content} for m in request.history[-8:]]

    return conv, history_turns


def _persist_and_build_response(
    db: Session,
    conv: AssistantConversation,
    request: ChatRequest,
    user: Optional[AuthenticatedUser],
    result_state: Dict[str, Any],
    answer_text: str,
    model_used: str,
    status_val: str,
    ollama_available: bool,
) -> ChatResponse:
    tools_used = result_state.get("tools_used") or []
    sources_raw = result_state.get("sources") or []
    data_refs_raw = result_state.get("data_references") or []
    pred_refs_raw = result_state.get("prediction_references") or []
    ref_projects_raw = result_state.get("referenced_projects") or []
    followups = result_state.get("suggested_followups") or []
    resolved_project_id = result_state.get("selected_project_id") or conv.project_id

    if resolved_project_id and conv.project_id != resolved_project_id:
        conv.project_id = resolved_project_id
    conv.updated_at = datetime.utcnow()

    user_msg = AssistantMessage(
        conversation_id=conv.id,
        role="user",
        content=request.message.strip(),
        status="success",
    )
    bot_msg = AssistantMessage(
        conversation_id=conv.id,
        role="assistant",
        content=answer_text,
        sources_raw=json.dumps(sources_raw),
        data_references_raw=json.dumps(data_refs_raw),
        prediction_references_raw=json.dumps(pred_refs_raw),
        tools_used_raw=json.dumps(tools_used),
        model_name=model_used,
        status=status_val,
    )
    db.add(user_msg)
    db.add(bot_msg)

    if any(t in tools_used for t in ("run_ml_prediction", "search_documents", "get_vulnerability_assessment")):
        db.add(
            AuditLog(
                action="ASSISTANT_HYBRID_QUERY",
                entity_type="ASSISTANT_CONVERSATION",
                entity_id=conv.id,
                performed_by=user.username if user else "anonymous_portfolio",
                details=f"Intent={result_state.get('intent')}, tools={','.join(tools_used)}, status={status_val}",
            )
        )

    db.commit()

    return ChatResponse(
        response=answer_text,
        answer=answer_text,
        conversation_id=conv.id,
        project_id=resolved_project_id,
        tools_used=tools_used,
        referenced_projects=[ReferencedProject(**rp) for rp in ref_projects_raw],
        sources=[DocumentSource(**s) for s in sources_raw],
        data_references=[DataReference(**d) for d in data_refs_raw],
        prediction_references=[PredictionReference(**p) for p in pred_refs_raw],
        suggested_followups=followups,
        model=model_used,
        status=status_val,
        intent=result_state.get("intent"),
        ollama_available=ollama_available,
    )


def process_assistant_chat(
    db: Session,
    request: ChatRequest,
    user: Optional[AuthenticatedUser] = None,
) -> ChatResponse:
    """
    Execute a Hybrid Agentic RAG turn via LangGraph, persist conversation history,
    enforce user-level conversation isolation, and return grounded citations.
    """
    conv, history_turns = _prepare_conversation(db, request, user)

    graph = get_assistant_graph()
    result_state = graph.invoke(
        {
            "user_query": request.message,
            "user": user,
            "conversation_id": conv.id,
            "history": history_turns,
            "explicit_project_id": request.project_id,
            "context_project_id": conv.project_id,
            "db": db,
        }
    )

    return _persist_and_build_response(
        db=db,
        conv=conv,
        request=request,
        user=user,
        result_state=result_state,
        answer_text=result_state.get("generated_answer") or "Unable to process request.",
        model_used=result_state.get("model_used") or settings.OLLAMA_MODEL,
        status_val=result_state.get("status") or "success",
        ollama_available=bool(result_state.get("ollama_available", True)),
    )


def _sse_event(event_name: str, payload: Dict[str, Any]) -> str:
    return f"event: {event_name}\ndata: {json.dumps(payload, default=str)}\n\n"


def stream_assistant_chat(
    db: Session,
    request: ChatRequest,
    user: Optional[AuthenticatedUser] = None,
) -> Iterator[str]:
    """
    Run LangGraph retrieval synchronously (~100ms), emit metadata immediately,
    and stream Ollama tokens word-by-word via Server-Sent Events (SSE).
    """
    conv, history_turns = _prepare_conversation(db, request, user)

    graph = get_retrieval_graph()
    result_state = graph.invoke(
        {
            "user_query": request.message,
            "user": user,
            "conversation_id": conv.id,
            "history": history_turns,
            "explicit_project_id": request.project_id,
            "context_project_id": conv.project_id,
            "db": db,
        }
    )

    tools_used = result_state.get("tools_used") or []
    sources_raw = result_state.get("sources") or []
    data_refs_raw = result_state.get("data_references") or []
    pred_refs_raw = result_state.get("prediction_references") or []
    ref_projects_raw = result_state.get("referenced_projects") or []
    followups = result_state.get("suggested_followups") or []
    resolved_project_id = result_state.get("selected_project_id") or conv.project_id

    yield _sse_event(
        "meta",
        {
            "conversation_id": conv.id,
            "project_id": resolved_project_id,
            "tools_used": tools_used,
            "referenced_projects": ref_projects_raw,
            "sources": sources_raw,
            "data_references": data_refs_raw,
            "prediction_references": pred_refs_raw,
            "suggested_followups": followups,
            "intent": result_state.get("intent"),
        },
    )

    if result_state.get("validation_error"):
        answer_text = result_state["validation_error"]
        yield _sse_event("token", {"token": answer_text})
        final_resp = _persist_and_build_response(
            db, conv, request, user, result_state, answer_text, settings.OLLAMA_MODEL, "error", True
        )
        yield _sse_event("done", final_resp.model_dump(mode="json"))
        return

    system_prompt, user_prompt, insufficient_msg = build_llm_prompts(result_state)
    if insufficient_msg:
        yield _sse_event("token", {"token": insufficient_msg})
        final_resp = _persist_and_build_response(
            db, conv, request, user, result_state, insufficient_msg, settings.OLLAMA_MODEL, "insufficient_evidence", True
        )
        yield _sse_event("done", final_resp.model_dump(mode="json"))
        return

    chunks: List[str] = []
    model_used = settings.OLLAMA_MODEL
    ollama_ok = True
    err_detail: Optional[str] = None

    for kind, val in stream_with_ollama(
        system_prompt=system_prompt or "",
        user_prompt=user_prompt or "",
        history=history_turns,
    ):
        if kind == "start":
            model_used = val
        elif kind == "token":
            chunks.append(val)
            yield _sse_event("token", {"token": val})
        elif kind == "error":
            ollama_ok = False
            err_detail = val
            break

    if ollama_ok and chunks:
        raw_answer = "".join(chunks)
        final_answer = apply_structured_guarantees(result_state, raw_answer)
        if final_answer != raw_answer:
            yield _sse_event("replace", {"content": final_answer})
        final_resp = _persist_and_build_response(
            db, conv, request, user, result_state, final_answer, model_used, "success", True
        )
    else:
        fallback_text = _synthesize_deterministic_fallback(result_state, err_detail)
        yield _sse_event("replace", {"content": fallback_text})
        final_resp = _persist_and_build_response(
            db, conv, request, user, result_state, fallback_text, settings.OLLAMA_MODEL, "degraded_ollama_unavailable", False
        )

    yield _sse_event("done", final_resp.model_dump(mode="json"))


def list_conversations(
    db: Session,
    user: AuthenticatedUser,
    limit: int = 30,
) -> List[ConversationSummaryOut]:
    convs = db.scalars(
        select(AssistantConversation)
        .filter(AssistantConversation.user_id == user.user_id)
        .order_by(desc(AssistantConversation.updated_at))
        .limit(limit)
    ).all()
    return [
        ConversationSummaryOut(
            id=c.id,
            title=c.title,
            project_id=c.project_id,
            message_count=len(c.messages),
            created_at=c.created_at,
            updated_at=c.updated_at,
        )
        for c in convs
    ]


def get_conversation_detail(
    db: Session,
    conversation_id: str,
    user: AuthenticatedUser,
) -> Optional[ConversationDetailOut]:
    conv = db.get(AssistantConversation, conversation_id)
    if not conv:
        return None
    if conv.user_id != user.user_id and user.role != "ADMIN":
        raise PermissionError("You are not authorized to access this conversation.")

    messages = [
        ConversationMessageOut(
            id=m.id,
            role=m.role,
            content=m.content,
            sources=[DocumentSource(**s) for s in m.sources],
            data_references=[DataReference(**d) for d in m.data_references],
            prediction_references=[PredictionReference(**p) for p in m.prediction_references],
            tools_used=m.tools_used,
            model_name=m.model_name,
            status=m.status,
            created_at=m.created_at,
        )
        for m in conv.messages
    ]
    return ConversationDetailOut(
        id=conv.id,
        title=conv.title,
        project_id=conv.project_id,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        messages=messages,
    )


def delete_conversation(
    db: Session,
    conversation_id: str,
    user: AuthenticatedUser,
) -> bool:
    conv = db.get(AssistantConversation, conversation_id)
    if not conv:
        return False
    if conv.user_id != user.user_id and user.role != "ADMIN":
        raise PermissionError("You are not authorized to delete this conversation.")

    db.delete(conv)
    db.add(
        AuditLog(
            action="ASSISTANT_CONVERSATION_DELETED",
            entity_type="ASSISTANT_CONVERSATION",
            entity_id=conversation_id,
            performed_by=user.username,
            details=f"Deleted conversation '{conv.title}'.",
        )
    )
    db.commit()
    return True


def get_assistant_status(db: Session) -> AssistantStatusResponse:
    """Return live Ollama/Qwen, embedding model, FAISS vector store, and document indexing status."""
    ollama = check_ollama_status(timeout_sec=2.0)
    emb_ok, emb_err = EmbeddingService.is_available()
    store_stats = get_vector_store().stats()

    total_docs = db.scalar(select(func.count(RagDocument.id))) or 0
    indexed_docs = db.scalar(
        select(func.count(RagDocument.id)).filter(RagDocument.indexing_status == "INDEXED")
    ) or 0
    ocr_docs = db.scalar(
        select(func.count(RagDocument.id)).filter(RagDocument.indexing_status == "OCR_REQUIRED")
    ) or 0
    failed_docs = db.scalar(
        select(func.count(RagDocument.id)).filter(RagDocument.indexing_status == "FAILED")
    ) or 0

    err_parts = [e for e in (ollama.error_detail, emb_err) if e]
    return AssistantStatusResponse(
        backend_status="operational",
        ollama_connected=ollama.connected,
        ollama_base_url=settings.OLLAMA_BASE_URL,
        configured_model=ollama.active_model or settings.OLLAMA_MODEL,
        model_available=ollama.model_available,
        available_models=ollama.available_models,
        embedding_model=settings.RAG_EMBEDDING_MODEL,
        embedding_available=emb_ok,
        vector_store_type=store_stats["vector_store_type"],
        vector_store_ready=store_stats["ready"],
        total_indexed_vectors=store_stats["total_vectors"],
        total_documents=int(total_docs),
        indexed_documents=int(indexed_docs),
        ocr_required_documents=int(ocr_docs),
        failed_documents=int(failed_docs),
        error_detail=" | ".join(err_parts) if err_parts else None,
    )
