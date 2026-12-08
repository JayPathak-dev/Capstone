from dataclasses import dataclass
from typing import List, Optional
from langchain_text_splitters import RecursiveCharacterTextSplitter
from backend.app.core.config import settings
from backend.app.rag.extractor import ExtractedSegment


@dataclass
class TextChunk:
    chunk_index: int
    text: str
    page_number: Optional[int]
    section_heading: Optional[str]


def chunk_segments(
    segments: List[ExtractedSegment],
    chunk_size: Optional[int] = None,
    chunk_overlap: Optional[int] = None,
) -> List[TextChunk]:
    """
    Split extracted document segments into overlapping chunks using LangChain's
    RecursiveCharacterTextSplitter while preserving page and heading metadata.
    """
    size = chunk_size or settings.RAG_CHUNK_SIZE
    overlap = min(chunk_overlap if chunk_overlap is not None else settings.RAG_CHUNK_OVERLAP, max(0, size - 20))

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=size,
        chunk_overlap=overlap,
        separators=["\n\n", "\n", ". ", "; ", ", ", " ", ""],
    )

    chunks: List[TextChunk] = []
    idx = 0
    for seg in segments:
        if not seg.text or not seg.text.strip():
            continue
        pieces = splitter.split_text(seg.text)
        for piece in pieces:
            cleaned = piece.strip()
            if cleaned:
                chunks.append(
                    TextChunk(
                        chunk_index=idx,
                        text=cleaned,
                        page_number=seg.page_number,
                        section_heading=seg.section_heading,
                    )
                )
                idx += 1
    return chunks
