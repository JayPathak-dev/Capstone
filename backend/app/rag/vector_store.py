import json
import os
import threading
from typing import Any, Dict, List, Optional, Sequence
import faiss
import numpy as np
from backend.app.core.config import settings


class PersistentFaissStore:
    """
    Thread-safe persistent FAISS vector store (IndexFlatIP over normalized vectors)
    with metadata filtering, deletion, and disk persistence across restarts.
    """

    def __init__(self, storage_dir: Optional[str] = None):
        self._lock = threading.RLock()
        self.base_dir = storage_dir or os.path.join(settings.RAG_STORAGE_DIR, "faiss")
        self.index_path = os.path.join(self.base_dir, "index.faiss")
        self.meta_path = os.path.join(self.base_dir, "metadata.json")
        self._index: Optional[faiss.IndexFlatIP] = None
        self._metadata: List[Dict[str, Any]] = []
        self._dim: Optional[int] = None
        self._load_or_init()

    def _load_or_init(self):
        with self._lock:
            os.makedirs(self.base_dir, exist_ok=True)
            if os.path.exists(self.index_path) and os.path.exists(self.meta_path):
                try:
                    self._index = faiss.read_index(self.index_path)
                    with open(self.meta_path, "r", encoding="utf-8") as f:
                        self._metadata = json.load(f)
                    self._dim = self._index.d
                    if self._index.ntotal != len(self._metadata):
                        # Reconcile mismatch defensively
                        min_len = min(self._index.ntotal, len(self._metadata))
                        self._metadata = self._metadata[:min_len]
                    return
                except Exception:
                    pass
            self._index = None
            self._metadata = []
            self._dim = None

    def _persist(self):
        os.makedirs(self.base_dir, exist_ok=True)
        if self._index is not None:
            faiss.write_index(self._index, self.index_path)
        elif os.path.exists(self.index_path):
            os.remove(self.index_path)

        with open(self.meta_path, "w", encoding="utf-8") as f:
            json.dump(self._metadata, f, ensure_ascii=False)

    def add_items(
        self,
        embeddings: np.ndarray,
        metadatas: List[Dict[str, Any]],
    ) -> List[int]:
        if len(metadatas) == 0:
            return []
        arr = np.asarray(embeddings, dtype="float32")
        if arr.ndim == 1:
            arr = arr.reshape(1, -1)
        faiss.normalize_L2(arr)

        with self._lock:
            dim = arr.shape[1]
            if self._index is None:
                self._index = faiss.IndexFlatIP(dim)
                self._dim = dim
            elif self._dim != dim:
                raise ValueError(f"Embedding dimension mismatch: expected {self._dim}, got {dim}.")

            start_id = int(self._index.ntotal)
            self._index.add(arr)
            assigned_ids = list(range(start_id, start_id + len(metadatas)))
            for vid, meta in zip(assigned_ids, metadatas):
                rec = dict(meta)
                rec["vector_id"] = vid
                self._metadata.append(rec)
            self._persist()
            return assigned_ids

    def delete_by_document_id(self, document_id: str) -> int:
        with self._lock:
            if self._index is None or not self._metadata:
                return 0
            keep_indices = [
                i for i, m in enumerate(self._metadata) if m.get("document_id") != document_id
            ]
            removed = len(self._metadata) - len(keep_indices)
            if removed == 0:
                return 0

            if not keep_indices:
                self._index = None
                self._metadata = []
                self._dim = None
                self._persist()
                return removed

            dim = self._index.d
            vectors = np.vstack([self._index.reconstruct(i) for i in keep_indices]).astype("float32")
            new_index = faiss.IndexFlatIP(dim)
            new_index.add(vectors)
            new_meta = []
            for new_vid, old_idx in enumerate(keep_indices):
                rec = dict(self._metadata[old_idx])
                rec["vector_id"] = new_vid
                new_meta.append(rec)

            self._index = new_index
            self._metadata = new_meta
            self._persist()
            return removed

    def search(
        self,
        query_embedding: np.ndarray,
        top_k: int = 5,
        project_id: Optional[str] = None,
        document_id: Optional[str] = None,
        allowed_access_levels: Optional[Sequence[str]] = None,
        min_score: float = 0.05,
    ) -> List[Dict[str, Any]]:
        with self._lock:
            if self._index is None or self._index.ntotal == 0:
                return []

            q = np.asarray(query_embedding, dtype="float32").reshape(1, -1)
            faiss.normalize_L2(q)

            # Search broad pool first so metadata filters have enough candidates
            search_k = min(int(self._index.ntotal), max(top_k * 8, 40))
            scores, indices = self._index.search(q, search_k)

            allowed_set = set(allowed_access_levels) if allowed_access_levels is not None else None
            results: List[Dict[str, Any]] = []

            for score, idx in zip(scores[0], indices[0]):
                if idx < 0 or idx >= len(self._metadata):
                    continue
                if float(score) < min_score:
                    continue
                meta = self._metadata[idx]
                if project_id and meta.get("project_id") != project_id:
                    continue
                if document_id and meta.get("document_id") != document_id:
                    continue
                if allowed_set is not None and meta.get("access_level") not in allowed_set:
                    continue

                item = dict(meta)
                item["similarity_score"] = round(float(score), 4)
                results.append(item)
                if len(results) >= top_k:
                    break

            return results

    def stats(self) -> Dict[str, Any]:
        with self._lock:
            return {
                "vector_store_type": "faiss",
                "ready": True,
                "total_vectors": int(self._index.ntotal) if self._index is not None else 0,
                "dimension": self._dim,
                "storage_dir": self.base_dir,
            }


_STORE_LOCK = threading.Lock()
_STORE_INSTANCES: Dict[str, PersistentFaissStore] = {}


def get_vector_store() -> PersistentFaissStore:
    key = os.path.abspath(os.path.join(settings.RAG_STORAGE_DIR, "faiss"))
    with _STORE_LOCK:
        if key not in _STORE_INSTANCES:
            _STORE_INSTANCES[key] = PersistentFaissStore(key)
        return _STORE_INSTANCES[key]
