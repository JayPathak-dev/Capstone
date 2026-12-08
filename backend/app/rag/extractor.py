import hashlib
import os
import re
import uuid
from dataclasses import dataclass, field
from typing import List, Optional
from backend.app.core.config import settings

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt"}


@dataclass
class ExtractedSegment:
    text: str
    page_number: Optional[int] = None
    section_heading: Optional[str] = None


@dataclass
class ExtractionResult:
    segments: List[ExtractedSegment] = field(default_factory=list)
    page_count: int = 0
    ocr_required: bool = False
    error_message: Optional[str] = None


def sanitize_filename(raw_filename: str) -> str:
    """Prevent path traversal and sanitize untrusted upload filenames."""
    base = os.path.basename(raw_filename or "document.txt")
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._")
    return cleaned or f"document_{uuid.uuid4().hex[:8]}"


def get_uploads_dir() -> str:
    path = os.path.join(settings.RAG_STORAGE_DIR, "uploads")
    os.makedirs(path, exist_ok=True)
    return path


def validate_and_store_file(file_bytes: bytes, raw_filename: str) -> tuple[str, str, str, int, str]:
    """
    Validate file extension, size limit, and non-empty payload; store securely.
    Returns (safe_display_name, stored_filename, file_ext, size_bytes, sha256_hex).
    """
    if not file_bytes:
        raise ValueError("Uploaded file is empty.")

    max_bytes = settings.RAG_MAX_UPLOAD_MB * 1024 * 1024
    if len(file_bytes) > max_bytes:
        raise ValueError(
            f"File size ({len(file_bytes) / (1024 * 1024):.1f} MB) exceeds maximum limit of {settings.RAG_MAX_UPLOAD_MB} MB."
        )

    safe_name = sanitize_filename(raw_filename)
    _, ext = os.path.splitext(safe_name)
    ext = ext.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError(
            f"Unsupported file type '{ext or 'unknown'}'. Allowed types: PDF (.pdf), Word (.docx), Text (.txt)."
        )

    sha256_hex = hashlib.sha256(file_bytes).hexdigest()
    stored_filename = f"{uuid.uuid4().hex}_{safe_name}"
    uploads_dir = get_uploads_dir()
    dest_path = os.path.abspath(os.path.join(uploads_dir, stored_filename))
    if not dest_path.startswith(os.path.abspath(uploads_dir) + os.sep):
        raise ValueError("Invalid storage path detected.")

    with open(dest_path, "wb") as f:
        f.write(file_bytes)

    return safe_name, stored_filename, ext, len(file_bytes), sha256_hex


def extract_document_segments(file_path: str, file_ext: str) -> ExtractionResult:
    """
    Extract structured text segments with page numbers and section headings
    from PDF, DOCX, or TXT files. Detects scanned/empty PDFs requiring OCR.
    """
    ext = file_ext.lower()
    if not os.path.exists(file_path):
        return ExtractionResult(error_message="Stored document file could not be located.")

    if ext == ".pdf":
        try:
            from pypdf import PdfReader

            reader = PdfReader(file_path)
            total_pages = len(reader.pages)
            segments: List[ExtractedSegment] = []
            total_chars = 0

            for page_idx, page in enumerate(reader.pages, start=1):
                raw_text = (page.extract_text() or "").strip()
                cleaned = re.sub(r"\s+\n", "\n", raw_text).strip()
                if cleaned:
                    total_chars += len(re.sub(r"\s+", "", cleaned))
                    first_line = cleaned.splitlines()[0].strip()[:120]
                    heading = first_line if len(first_line) <= 90 else None
                    segments.append(
                        ExtractedSegment(
                            text=cleaned,
                            page_number=page_idx,
                            section_heading=heading,
                        )
                    )

            if total_pages > 0 and total_chars < 30:
                return ExtractionResult(
                    segments=[],
                    page_count=total_pages,
                    ocr_required=True,
                    error_message=(
                        "Scanned or image-only PDF detected: no extractable text found. "
                        "OCR preprocessing is required before this document can be indexed."
                    ),
                )

            if not segments:
                return ExtractionResult(
                    segments=[],
                    page_count=total_pages,
                    error_message="No extractable text found in PDF document.",
                )
            return ExtractionResult(segments=segments, page_count=total_pages)
        except Exception as exc:
            return ExtractionResult(error_message=f"PDF extraction failed: {exc}")

    if ext == ".docx":
        try:
            from docx import Document

            doc = Document(file_path)
            segments = []
            current_heading: Optional[str] = None
            buffer_lines: List[str] = []

            def _flush():
                if buffer_lines:
                    joined = "\n".join(buffer_lines).strip()
                    if joined:
                        segments.append(
                            ExtractedSegment(
                                text=joined,
                                page_number=None,
                                section_heading=current_heading,
                            )
                        )
                    buffer_lines.clear()

            for para in doc.paragraphs:
                txt = (para.text or "").strip()
                if not txt:
                    continue
                style_name = (para.style.name if para.style else "") or ""
                if style_name.lower().startswith("heading"):
                    _flush()
                    current_heading = txt[:140]
                else:
                    buffer_lines.append(txt)

            # Extract tables as structured rows so table information isn't lost
            for tbl in doc.tables:
                table_lines = []
                for row in tbl.rows:
                    cells = [c.text.strip().replace("\n", " ") for c in row.cells]
                    if any(cells):
                        table_lines.append(" | ".join(cells))
                if table_lines:
                    buffer_lines.append("\n".join(table_lines))

            _flush()
            if not segments:
                return ExtractionResult(error_message="DOCX document contains no extractable text.")
            return ExtractionResult(segments=segments, page_count=max(1, len(segments)))
        except Exception as exc:
            return ExtractionResult(error_message=f"DOCX extraction failed: {exc}")

    if ext == ".txt":
        try:
            with open(file_path, "rb") as f:
                raw_bytes = f.read()
            try:
                text = raw_bytes.decode("utf-8")
            except UnicodeDecodeError:
                text = raw_bytes.decode("latin-1", errors="replace")

            text = text.strip()
            if not text:
                return ExtractionResult(error_message="Text document is empty.")

            segments = []
            current_heading = None
            current_block: List[str] = []
            for line in text.splitlines():
                stripped = line.strip()
                if stripped.startswith("#"):
                    if current_block:
                        segments.append(
                            ExtractedSegment(
                                text="\n".join(current_block).strip(),
                                page_number=1,
                                section_heading=current_heading,
                            )
                        )
                        current_block.clear()
                    current_heading = stripped.lstrip("#").strip()[:140]
                elif stripped:
                    current_block.append(line)

            if current_block:
                segments.append(
                    ExtractedSegment(
                        text="\n".join(current_block).strip(),
                        page_number=1,
                        section_heading=current_heading,
                    )
                )

            return ExtractionResult(segments=segments, page_count=1)
        except Exception as exc:
            return ExtractionResult(error_message=f"Text extraction failed: {exc}")

    return ExtractionResult(error_message=f"Unsupported file extension: {file_ext}")
