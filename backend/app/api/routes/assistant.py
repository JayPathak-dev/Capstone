from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from backend.app.core.security import (
    ASSESSMENT_READ_ROLES,
    ASSESSMENT_WRITE_ROLES,
    AuthenticatedUser,
    get_current_user,
    get_optional_current_user,
    require_roles,
)
from backend.app.db.session import get_db
from backend.app.rag.document_service import (
    delete_document,
    get_document,
    list_documents,
    reindex_document,
    upload_and_index_document,
)
from backend.app.schemas.assistant import (
    AssistantStatusResponse,
    ChatRequest,
    ChatResponse,
    ConversationDetailOut,
    ConversationSummaryOut,
    RagDocumentListResponse,
    RagDocumentOut,
)
from backend.app.services.assistant import (
    delete_conversation,
    get_assistant_status,
    get_conversation_detail,
    list_conversations,
    process_assistant_chat,
    stream_assistant_chat,
)

router = APIRouter(prefix="/assistant", tags=["AI Assistant"])


@router.post("/chat", response_model=ChatResponse)
def chat_with_assistant(
    request: ChatRequest,
    db: Session = Depends(get_db),
    user: Optional[AuthenticatedUser] = Depends(get_optional_current_user),
):
    """Hybrid Agentic RAG endpoint orchestrated via LangGraph + Ollama (Qwen)."""
    try:
        return process_assistant_chat(db=db, request=request, user=user)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc))


@router.post("/chat/stream")
def stream_chat_with_assistant(
    request: ChatRequest,
    db: Session = Depends(get_db),
    user: Optional[AuthenticatedUser] = Depends(get_optional_current_user),
):
    """Streaming Hybrid Agentic RAG endpoint yielding Server-Sent Events word-by-word."""
    try:
        return StreamingResponse(
            stream_assistant_chat(db=db, request=request, user=user),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc))


@router.get("/status", response_model=AssistantStatusResponse)
def assistant_status(db: Session = Depends(get_db)):
    """Report Ollama/Qwen connectivity, local embedding readiness, and FAISS indexing status."""
    return get_assistant_status(db)


@router.get("/conversations", response_model=List[ConversationSummaryOut])
def get_conversations(
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """List persistent assistant conversations owned by the current authenticated user."""
    return list_conversations(db=db, user=user)


@router.get("/conversations/{conversation_id}", response_model=ConversationDetailOut)
def get_conversation(
    conversation_id: str,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Retrieve full message history for a conversation owned by the current user."""
    try:
        conv = get_conversation_detail(db=db, conversation_id=conversation_id, user=user)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc))
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    return conv


@router.delete("/conversations/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_conversation(
    conversation_id: str,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(get_current_user),
):
    """Delete a conversation and its messages."""
    try:
        deleted = delete_conversation(db=db, conversation_id=conversation_id, user=user)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc))
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")
    return None


@router.post("/documents/upload", response_model=RagDocumentOut, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    document_type: str = Form("General"),
    project_id: Optional[str] = Form(None),
    access_level: str = Form("PUBLIC_PORTFOLIO"),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(sorted(ASSESSMENT_WRITE_ROLES))),
):
    """Upload, extract, chunk, embed, and index a PDF, DOCX, or TXT project document."""
    file_bytes = await file.read()
    try:
        doc = upload_and_index_document(
            db=db,
            file_bytes=file_bytes,
            filename=file.filename or "document.txt",
            document_type=document_type,
            project_id=project_id or None,
            access_level=access_level,
            user=user,
        )
        return RagDocumentOut.model_validate(doc)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.get("/documents", response_model=RagDocumentListResponse)
def get_documents(
    project_id: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(sorted(ASSESSMENT_READ_ROLES))),
):
    """List authorized uploaded knowledge-base documents and their indexing status."""
    docs = list_documents(db=db, user=user, project_id=project_id)
    return RagDocumentListResponse(
        total=len(docs),
        items=[RagDocumentOut.model_validate(d) for d in docs],
    )


@router.get("/documents/{document_id}", response_model=RagDocumentOut)
def get_document_detail(
    document_id: str,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(sorted(ASSESSMENT_READ_ROLES))),
):
    """Get metadata and indexing status for a single RAG document."""
    try:
        doc = get_document(db=db, document_id=document_id, user=user)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc))
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    return RagDocumentOut.model_validate(doc)


@router.delete("/documents/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_document(
    document_id: str,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(sorted(ASSESSMENT_WRITE_ROLES))),
):
    """Delete a document and purge its vectors from the persistent FAISS index."""
    try:
        deleted = delete_document(db=db, document_id=document_id, user=user)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc))
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    return None


@router.post("/documents/{document_id}/reindex", response_model=RagDocumentOut)
def trigger_reindex(
    document_id: str,
    db: Session = Depends(get_db),
    user: AuthenticatedUser = Depends(require_roles(sorted(ASSESSMENT_WRITE_ROLES))),
):
    """Re-extract, re-chunk, and re-index a stored knowledge-base document."""
    try:
        doc = reindex_document(db=db, document_id=document_id, user=user)
    except PermissionError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc))
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    return RagDocumentOut.model_validate(doc)
