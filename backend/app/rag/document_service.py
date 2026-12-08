import os
from typing import List, Optional, Sequence
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.security import AuthenticatedUser
from backend.app.models.audit_log import AuditLog
from backend.app.models.assistant_models import RagDocument, RagDocumentChunk
from backend.app.models.project import Project
from backend.app.rag.chunker import chunk_segments
from backend.app.rag.embeddings import EmbeddingService
from backend.app.rag.extractor import (
    extract_document_segments,
    get_uploads_dir,
    validate_and_store_file,
)
from backend.app.rag.vector_store import get_vector_store

VALID_ACCESS_LEVELS = {"PUBLIC_PORTFOLIO", "PROJECT_RESTRICTED", "OFFICIAL_ONLY"}


def allowed_access_levels_for_user(user: Optional[AuthenticatedUser]) -> List[str]:
    """Determine which document access tiers the current user is permitted to retrieve."""
    if user is None:
        return ["PUBLIC_PORTFOLIO"]
    if user.role in {"GOVERNMENT_OFFICIAL", "PROJECT_MANAGER", "ADMIN"}:
        return ["PUBLIC_PORTFOLIO", "PROJECT_RESTRICTED", "OFFICIAL_ONLY"]
    # AUDITOR can read portfolio & project documents, not restricted official-only drafts
    return ["PUBLIC_PORTFOLIO", "PROJECT_RESTRICTED"]


def _resolve_project_id(db: Session, project_id: Optional[str]) -> Optional[str]:
    if not project_id:
        return None
    proj = db.scalar(
        select(Project).filter(
            (Project.id == project_id) | (Project.project_code == project_id)
        )
    )
    if not proj:
        raise ValueError(f"Associated project '{project_id}' does not exist.")
    return proj.id


def _index_document_record(db: Session, doc: RagDocument, file_path: str) -> RagDocument:
    """Extract, chunk, embed, and index a persisted RagDocument record."""
    store = get_vector_store()
    # Remove any prior vectors for this document before re-indexing
    store.delete_by_document_id(doc.id)
    db.query(RagDocumentChunk).filter(RagDocumentChunk.document_id == doc.id).delete()

    extraction = extract_document_segments(file_path, doc.file_ext)
    doc.page_count = extraction.page_count

    if extraction.ocr_required:
        doc.indexing_status = "OCR_REQUIRED"
        doc.chunk_count = 0
        doc.error_message = extraction.error_message
        db.commit()
        db.refresh(doc)
        return doc

    if extraction.error_message or not extraction.segments:
        doc.indexing_status = "FAILED"
        doc.chunk_count = 0
        doc.error_message = extraction.error_message or "No text extracted from document."
        db.commit()
        db.refresh(doc)
        return doc

    chunks = chunk_segments(extraction.segments)
    if not chunks:
        doc.indexing_status = "FAILED"
        doc.chunk_count = 0
        doc.error_message = "Chunking produced zero usable text chunks."
        db.commit()
        db.refresh(doc)
        return doc

    try:
        embeddings = EmbeddingService.embed_texts([c.text for c in chunks])
    except Exception as exc:
        doc.indexing_status = "FAILED"
        doc.chunk_count = 0
        doc.error_message = str(exc)
        db.commit()
        db.refresh(doc)
        return doc

    metadatas = [
        {
            "chunk_id": f"{doc.id}:{c.chunk_index}",
            "document_id": doc.id,
            "document_name": doc.filename,
            "document_type": doc.document_type,
            "project_id": doc.project_id,
            "access_level": doc.access_level,
            "page_number": c.page_number,
            "section_heading": c.section_heading,
            "text_content": c.text,
        }
        for c in chunks
    ]
    vector_ids = store.add_items(embeddings, metadatas)

    for c, vid in zip(chunks, vector_ids):
        db.add(
            RagDocumentChunk(
                document_id=doc.id,
                chunk_index=c.chunk_index,
                page_number=c.page_number,
                section_heading=c.section_heading,
                project_id=doc.project_id,
                access_level=doc.access_level,
                text_content=c.text,
                vector_id=vid,
            )
        )

    doc.indexing_status = "INDEXED"
    doc.chunk_count = len(chunks)
    doc.error_message = None
    db.commit()
    db.refresh(doc)
    return doc


def upload_and_index_document(
    db: Session,
    file_bytes: bytes,
    filename: str,
    document_type: str,
    project_id: Optional[str],
    access_level: str,
    user: AuthenticatedUser,
) -> RagDocument:
    """Validate, deduplicate, store, extract, chunk, embed, and index an uploaded document."""
    norm_access = access_level if access_level in VALID_ACCESS_LEVELS else "PUBLIC_PORTFOLIO"
    resolved_project_id = _resolve_project_id(db, project_id)

    safe_name, stored_name, ext, size_bytes, sha256_hex = validate_and_store_file(file_bytes, filename)
    stored_path = os.path.join(get_uploads_dir(), stored_name)

    # Duplicate detection by SHA-256 + project_id
    dup = db.scalar(
        select(RagDocument).filter(
            RagDocument.file_hash == sha256_hex,
            RagDocument.project_id == resolved_project_id,
        )
    )
    if dup:
        if os.path.exists(stored_path):
            os.remove(stored_path)
        raise ValueError(
            f"Duplicate document detected: '{dup.filename}' with identical content is already uploaded (id={dup.id})."
        )

    doc = RagDocument(
        filename=safe_name,
        stored_filename=stored_name,
        file_ext=ext,
        file_size_bytes=size_bytes,
        file_hash=sha256_hex,
        document_type=document_type or "General",
        project_id=resolved_project_id,
        access_level=norm_access,
        uploaded_by=user.username,
        uploaded_role=user.role,
        indexing_status="PENDING",
    )
    db.add(doc)
    db.flush()

    doc = _index_document_record(db, doc, stored_path)

    db.add(
        AuditLog(
            action="RAG_DOCUMENT_UPLOADED",
            entity_type="RAG_DOCUMENT",
            entity_id=doc.id,
            performed_by=user.username,
            details=(
                f"Uploaded '{doc.filename}' ({doc.document_type}, {doc.access_level}) "
                f"-> status={doc.indexing_status}, chunks={doc.chunk_count}."
            ),
        )
    )
    db.commit()
    db.refresh(doc)
    return doc


def list_documents(
    db: Session,
    user: Optional[AuthenticatedUser],
    project_id: Optional[str] = None,
) -> List[RagDocument]:
    allowed = allowed_access_levels_for_user(user)
    query = select(RagDocument).filter(RagDocument.access_level.in_(allowed))
    if project_id:
        query = query.filter(RagDocument.project_id == project_id)
    return db.scalars(query.order_by(desc(RagDocument.created_at))).all()


def get_document(
    db: Session,
    document_id: str,
    user: Optional[AuthenticatedUser],
) -> Optional[RagDocument]:
    doc = db.get(RagDocument, document_id)
    if not doc:
        return None
    if doc.access_level not in allowed_access_levels_for_user(user):
        raise PermissionError("You are not authorized to access this document.")
    return doc


def reindex_document(
    db: Session,
    document_id: str,
    user: AuthenticatedUser,
) -> Optional[RagDocument]:
    doc = db.get(RagDocument, document_id)
    if not doc:
        return None
    if doc.access_level not in allowed_access_levels_for_user(user):
        raise PermissionError("You are not authorized to reindex this document.")

    file_path = os.path.join(get_uploads_dir(), doc.stored_filename)
    doc = _index_document_record(db, doc, file_path)
    db.add(
        AuditLog(
            action="RAG_DOCUMENT_REINDEXED",
            entity_type="RAG_DOCUMENT",
            entity_id=doc.id,
            performed_by=user.username,
            details=f"Re-indexed '{doc.filename}' -> status={doc.indexing_status}, chunks={doc.chunk_count}.",
        )
    )
    db.commit()
    db.refresh(doc)
    return doc


def delete_document(
    db: Session,
    document_id: str,
    user: AuthenticatedUser,
) -> bool:
    doc = db.get(RagDocument, document_id)
    if not doc:
        return False
    if doc.access_level not in allowed_access_levels_for_user(user):
        raise PermissionError("You are not authorized to delete this document.")

    store = get_vector_store()
    store.delete_by_document_id(doc.id)

    file_path = os.path.join(get_uploads_dir(), doc.stored_filename)
    if os.path.exists(file_path):
        try:
            os.remove(file_path)
        except Exception:
            pass

    filename = doc.filename
    db.delete(doc)
    db.add(
        AuditLog(
            action="RAG_DOCUMENT_DELETED",
            entity_type="RAG_DOCUMENT",
            entity_id=document_id,
            performed_by=user.username,
            details=f"Deleted document '{filename}' and purged associated FAISS vectors.",
        )
    )
    db.commit()
    return True


def retrieve_relevant_chunks(
    query: str,
    user: Optional[AuthenticatedUser],
    project_id: Optional[str] = None,
    document_id: Optional[str] = None,
    top_k: Optional[int] = None,
) -> dict:
    """
    Search persistent FAISS vector store with authorization and project scoping.
    Returns dict with `chunks` and optional `error` / `available` flags.
    """
    store = get_vector_store()
    stats = store.stats()
    if stats["total_vectors"] == 0:
        return {"available": True, "chunks": [], "message": "No indexed documents in vector store."}

    try:
        q_vec = EmbeddingService.embed_query(query)
    except Exception as exc:
        return {"available": False, "chunks": [], "message": str(exc)}

    k = top_k or settings.RAG_TOP_K
    allowed = allowed_access_levels_for_user(user)
    hits = store.search(
        query_embedding=q_vec,
        top_k=k,
        project_id=project_id,
        document_id=document_id,
        allowed_access_levels=allowed,
        min_score=-1.0 if project_id else 0.05,
    )
    return {"available": True, "chunks": hits, "message": None}
