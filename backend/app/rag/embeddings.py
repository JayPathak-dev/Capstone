import threading
from typing import List, Optional, Tuple
import numpy as np
from backend.app.core.config import settings


class EmbeddingService:
    """
    Thread-safe singleton wrapper around SentenceTransformer embeddings.
    Generates embeddings locally so confidential project documents never leave the host.
    """

    _lock = threading.Lock()
    _model = None
    _model_name: Optional[str] = None
    _last_error: Optional[str] = None

    @classmethod
    def get_model(cls) -> Tuple[Optional[object], Optional[str]]:
        target_name = settings.RAG_EMBEDDING_MODEL
        if cls._model is not None and cls._model_name == target_name:
            return cls._model, None

        with cls._lock:
            if cls._model is not None and cls._model_name == target_name:
                return cls._model, None
            try:
                from sentence_transformers import SentenceTransformer

                cls._model = SentenceTransformer(target_name)
                cls._model_name = target_name
                cls._last_error = None
                return cls._model, None
            except Exception as exc:
                cls._last_error = f"Embedding model '{target_name}' unavailable: {exc}"
                return None, cls._last_error

    @classmethod
    def is_available(cls) -> Tuple[bool, Optional[str]]:
        model, err = cls.get_model()
        return (model is not None), err

    @classmethod
    def embed_texts(cls, texts: List[str]) -> np.ndarray:
        if not texts:
            return np.empty((0, 384), dtype="float32")
        model, err = cls.get_model()
        if model is None:
            raise RuntimeError(err or "Embedding model is unavailable.")
        vectors = model.encode(texts, normalize_embeddings=True, show_progress_bar=False)
        arr = np.asarray(vectors, dtype="float32")
        if arr.ndim == 1:
            arr = arr.reshape(1, -1)
        return arr

    @classmethod
    def embed_query(cls, text: str) -> np.ndarray:
        return cls.embed_texts([text])[0]
