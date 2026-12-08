from datetime import datetime
from typing import Any, List, Optional
import json
import uuid
from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from backend.app.db.base import Base


class AssistantConversation(Base):
    __tablename__ = "assistant_conversations"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    user_id: Mapped[str] = mapped_column(String(128), index=True, nullable=False)
    user_role: Mapped[str] = mapped_column(String(64), default="GOVERNMENT_OFFICIAL", nullable=False)
    title: Mapped[str] = mapped_column(String(255), default="New Infrastructure Inquiry", nullable=False)
    project_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="SET NULL"), index=True, nullable=True
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, server_default=func.now(), onupdate=datetime.utcnow, index=True
    )

    messages: Mapped[List["AssistantMessage"]] = relationship(
        "AssistantMessage",
        back_populates="conversation",
        cascade="all, delete-orphan",
        order_by="AssistantMessage.created_at",
    )


class AssistantMessage(Base):
    __tablename__ = "assistant_messages"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    conversation_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("assistant_conversations.id", ondelete="CASCADE"), index=True, nullable=False
    )
    role: Mapped[str] = mapped_column(String(16), nullable=False)  # user | assistant
    content: Mapped[str] = mapped_column(Text, nullable=False)
    sources_raw: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    data_references_raw: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    prediction_references_raw: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    tools_used_raw: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    model_name: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="success", nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, server_default=func.now(), index=True
    )

    conversation: Mapped["AssistantConversation"] = relationship(
        "AssistantConversation", back_populates="messages"
    )

    @staticmethod
    def _load_list(raw: Optional[str]) -> list:
        if not raw:
            return []
        try:
            parsed = json.loads(raw)
            return parsed if isinstance(parsed, list) else []
        except Exception:
            return []

    @property
    def sources(self) -> list:
        return self._load_list(self.sources_raw)

    @property
    def data_references(self) -> list:
        return self._load_list(self.data_references_raw)

    @property
    def prediction_references(self) -> list:
        return self._load_list(self.prediction_references_raw)

    @property
    def tools_used(self) -> list:
        return self._load_list(self.tools_used_raw)


class RagDocument(Base):
    __tablename__ = "rag_documents"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    file_ext: Mapped[str] = mapped_column(String(16), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    file_hash: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    document_type: Mapped[str] = mapped_column(String(64), default="General", nullable=False)

    project_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="SET NULL"), index=True, nullable=True
    )
    # PUBLIC_PORTFOLIO, PROJECT_RESTRICTED, OFFICIAL_ONLY
    access_level: Mapped[str] = mapped_column(String(32), default="PUBLIC_PORTFOLIO", index=True, nullable=False)
    uploaded_by: Mapped[str] = mapped_column(String(128), nullable=False)
    uploaded_role: Mapped[str] = mapped_column(String(64), nullable=False)

    # PENDING, INDEXED, OCR_REQUIRED, FAILED
    indexing_status: Mapped[str] = mapped_column(String(32), default="PENDING", index=True, nullable=False)
    chunk_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    page_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, server_default=func.now(), index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, server_default=func.now(), onupdate=datetime.utcnow
    )

    chunks: Mapped[List["RagDocumentChunk"]] = relationship(
        "RagDocumentChunk",
        back_populates="document",
        cascade="all, delete-orphan",
        order_by="RagDocumentChunk.chunk_index",
    )


class RagDocumentChunk(Base):
    __tablename__ = "rag_document_chunks"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    document_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("rag_documents.id", ondelete="CASCADE"), index=True, nullable=False
    )
    chunk_index: Mapped[int] = mapped_column(Integer, nullable=False)
    page_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    section_heading: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    project_id: Mapped[Optional[str]] = mapped_column(String(36), index=True, nullable=True)
    access_level: Mapped[str] = mapped_column(String(32), default="PUBLIC_PORTFOLIO", nullable=False)
    text_content: Mapped[str] = mapped_column(Text, nullable=False)
    vector_id: Mapped[Optional[int]] = mapped_column(Integer, index=True, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=datetime.utcnow, server_default=func.now()
    )

    document: Mapped["RagDocument"] = relationship("RagDocument", back_populates="chunks")
