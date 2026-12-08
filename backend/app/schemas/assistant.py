from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field


class ChatMessage(BaseModel):
    role: str  # user, assistant, system
    content: str


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    conversation_id: Optional[str] = None
    project_id: Optional[str] = None
    history: List[ChatMessage] = []


class ReferencedProject(BaseModel):
    project_id: str
    project_code: str
    project_name: str
    sector: str
    risk_score: float
    risk_level: str


class DocumentSource(BaseModel):
    document_id: str
    document_name: str
    document_type: str
    page_number: Optional[int] = None
    section_heading: Optional[str] = None
    excerpt: str
    project_id: Optional[str] = None
    similarity_score: float = 0.0


class DataReference(BaseModel):
    source_type: str  # database, vulnerability_assessment, alert, milestone
    label: str
    project_id: Optional[str] = None
    project_code: Optional[str] = None
    details: Dict[str, Any] = Field(default_factory=dict)


class PredictionReference(BaseModel):
    model_name: str
    project_id: Optional[str] = None
    project_code: Optional[str] = None
    summary: str
    metrics: Dict[str, Any] = Field(default_factory=dict)


class ChatResponse(BaseModel):
    # Backward-compatible fields + new hybrid RAG fields
    response: str
    answer: str = ""
    conversation_id: str
    project_id: Optional[str] = None
    tools_used: List[str] = []
    referenced_projects: List[ReferencedProject] = []
    sources: List[DocumentSource] = []
    data_references: List[DataReference] = []
    prediction_references: List[PredictionReference] = []
    suggested_followups: List[str] = []
    model: str = "qwen2.5:3b"
    status: str = "success"  # success, degraded_ollama_unavailable, insufficient_evidence, error
    intent: Optional[str] = None
    ollama_available: bool = True


class ConversationMessageOut(BaseModel):
    id: str
    role: str
    content: str
    sources: List[DocumentSource] = []
    data_references: List[DataReference] = []
    prediction_references: List[PredictionReference] = []
    tools_used: List[str] = []
    model_name: Optional[str] = None
    status: str = "success"
    created_at: datetime


class ConversationSummaryOut(BaseModel):
    id: str
    title: str
    project_id: Optional[str] = None
    message_count: int
    created_at: datetime
    updated_at: datetime


class ConversationDetailOut(BaseModel):
    id: str
    title: str
    project_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    messages: List[ConversationMessageOut] = []


class RagDocumentOut(BaseModel):
    id: str
    filename: str
    file_ext: str
    file_size_bytes: int
    document_type: str
    project_id: Optional[str] = None
    access_level: str
    uploaded_by: str
    indexing_status: str
    chunk_count: int
    page_count: int
    error_message: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class RagDocumentListResponse(BaseModel):
    total: int
    items: List[RagDocumentOut]


class AssistantStatusResponse(BaseModel):
    backend_status: str
    ollama_connected: bool
    ollama_base_url: str
    configured_model: str
    model_available: bool
    available_models: List[str] = []
    embedding_model: str
    embedding_available: bool
    vector_store_type: str
    vector_store_ready: bool
    total_indexed_vectors: int
    total_documents: int
    indexed_documents: int
    ocr_required_documents: int
    failed_documents: int
    error_detail: Optional[str] = None
