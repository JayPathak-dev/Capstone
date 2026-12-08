import json
import os
from typing import List, Optional, Union
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))


class Settings(BaseSettings):
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    SECRET_KEY: str = "paimana-secret-key-development-environment-placeholder"
    API_V1_STR: str = "/api/v1"
    PROJECT_NAME: str = "PAIMANA Infrastructure Intelligence"

    # Database
    DATABASE_URL: str = "sqlite:///./paimana.db"

    # CORS
    CORS_ORIGINS: Union[List[str], str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str) and not v.startswith("["):
            return [i.strip() for i in v.split(",")]
        elif isinstance(v, str) and v.startswith("["):
            return json.loads(v)
        return v

    # ML & Inference
    ML_MODEL_DIR: str = "./ml/artifacts"
    ENABLE_FALLBACK_SCORING: bool = True

    # Vulnerability Assessment Thresholds (Configurable & Calibrated Status Documented)
    VULNERABILITY_THRESHOLD_MODERATE: float = 30.0
    VULNERABILITY_THRESHOLD_HIGH: float = 50.0
    VULNERABILITY_THRESHOLD_CRITICAL: float = 75.0
    VULNERABILITY_ALERT_MIN_SCORE: float = 50.0
    VULNERABILITY_CALIBRATION_STATUS: str = (
        "Provisional policy thresholds (0-29 Low, 30-49 Moderate, 50-74 High, 75-100 Critical); "
        "pending longitudinal calibration against completed ministry cohorts."
    )
    AUTH_TOKEN_EXPIRE_MINUTES: int = 480

    # AI Assistant & Hybrid RAG
    LLM_PROVIDER: str = "ollama"  # ollama, mock, gemini, openai
    GEMINI_API_KEY: str = ""
    OPENAI_API_KEY: str = ""
    LLM_MODEL_NAME: str = "qwen2.5:3b"

    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "qwen2.5:3b"
    OLLAMA_FALLBACK_MODEL: str = ""
    OLLAMA_TIMEOUT: int = 120
    OLLAMA_TEMPERATURE: float = 0.2

    RAG_EMBEDDING_MODEL: str = "sentence-transformers/all-MiniLM-L6-v2"
    RAG_CHUNK_SIZE: int = 800
    RAG_CHUNK_OVERLAP: int = 120
    RAG_TOP_K: int = 5
    RAG_VECTOR_STORE: str = "faiss"
    RAG_STORAGE_DIR: str = "./rag_storage"
    RAG_MAX_UPLOAD_MB: int = 25

    LOG_LEVEL: str = "INFO"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )


settings = Settings()


def resolve_ml_model_dir(model_dir: Optional[str] = None) -> str:
    """
    Resolve the ML artifact directory safely regardless of current working directory,
    while preserving explicit absolute paths or mocked temporary directories in tests.
    """
    target = (model_dir if model_dir is not None else settings.ML_MODEL_DIR).strip()
    if not target:
        return target
    if os.path.isabs(target) or os.path.exists(target):
        return os.path.normpath(target)
    repo_candidate = os.path.normpath(os.path.join(PROJECT_ROOT, target))
    if os.path.exists(repo_candidate):
        return repo_candidate
    return os.path.normpath(target)
