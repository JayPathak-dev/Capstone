import io
import os
import tempfile
import zlib
from unittest.mock import patch

import docx
import pytest

from backend.app.agent.nodes import node_classify_intent
from backend.app.agent.ollama_client import OllamaGenerationResult, OllamaStatus
from backend.app.core.config import settings
from backend.app.rag.vector_store import _STORE_INSTANCES


def _auth_headers(client, username="official_1", role="GOVERNMENT_OFFICIAL"):
    res = client.post(
        "/api/v1/auth/token",
        json={"username": username, "role": role, "full_name": f"User {username}"},
    )
    assert res.status_code == 200
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _make_minimal_pdf(text: str) -> bytes:
    """Create a valid single-page PDF with extractable text (or empty text if blank)."""
    stream_body = f"BT /F1 12 Tf 72 720 Td ({text}) Tj ET".encode("latin-1") if text else b""
    compressed = zlib.compress(stream_body)
    objs = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
        f"<< /Length {len(compressed)} /Filter /FlateDecode >>\nstream\n".encode("ascii") + compressed + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for i, obj in enumerate(objs, start=1):
        offsets.append(len(out))
        out.extend(f"{i} 0 obj\n".encode("ascii") + obj + b"\nendobj\n")
    xref = len(out)
    out.extend(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode("ascii"))
    return bytes(out)


def _make_docx_bytes(heading: str, body: str) -> bytes:
    doc = docx.Document()
    doc.add_heading(heading, level=1)
    doc.add_paragraph(body)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


@pytest.fixture(autouse=True)
def isolated_rag_storage(monkeypatch):
    with tempfile.TemporaryDirectory() as tmpdir:
        monkeypatch.setattr(settings, "RAG_STORAGE_DIR", tmpdir)
        _STORE_INSTANCES.clear()
        yield tmpdir
        _STORE_INSTANCES.clear()


def test_document_upload_validation_ocr_and_deletion(client):
    official_headers = _auth_headers(client, "doc_official", "GOVERNMENT_OFFICIAL")
    auditor_headers = _auth_headers(client, "doc_auditor", "AUDITOR")

    # 1. Unauthenticated upload -> 401; Auditor upload -> 403
    txt_files = {"file": ("dpr_note.txt", b"Land acquisition pending at km 12.", "text/plain")}
    assert client.post("/api/v1/assistant/documents/upload", files=txt_files).status_code == 401
    assert (
        client.post(
            "/api/v1/assistant/documents/upload",
            files={"file": ("dpr_note.txt", b"Land acquisition pending at km 12.", "text/plain")},
            headers=auditor_headers,
        ).status_code
        == 403
    )

    # 2. Unsupported file type -> 400
    bad_file = {"file": ("malware.exe", b"MZ...", "application/octet-stream")}
    assert (
        client.post("/api/v1/assistant/documents/upload", files=bad_file, headers=official_headers).status_code
        == 400
    )

    # 3. Scanned/empty PDF -> OCR_REQUIRED status
    scanned_pdf = _make_minimal_pdf("")
    res_ocr = client.post(
        "/api/v1/assistant/documents/upload",
        files={"file": ("scanned_dpr.pdf", scanned_pdf, "application/pdf")},
        data={"document_type": "DPR"},
        headers=official_headers,
    )
    assert res_ocr.status_code == 201
    assert res_ocr.json()["indexing_status"] == "OCR_REQUIRED"
    assert res_ocr.json()["chunk_count"] == 0

    # 4. Valid DOCX upload -> INDEXED + Reindex + Delete purges FAISS vectors
    docx_bytes = _make_docx_bytes(
        "Land Acquisition & Clearance",
        "Right-of-way handover for 14 hectares in Package-II remains pending district forest clearance.",
    )
    res_docx = client.post(
        "/api/v1/assistant/documents/upload",
        files={"file": ("clearance_report.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        data={"document_type": "Environmental Clearance", "access_level": "PUBLIC_PORTFOLIO"},
        headers=official_headers,
    )
    assert res_docx.status_code == 201
    doc_data = res_docx.json()
    assert doc_data["indexing_status"] == "INDEXED"
    assert doc_data["chunk_count"] >= 1
    doc_id = doc_data["id"]

    # Duplicate upload detection -> 400
    res_dup = client.post(
        "/api/v1/assistant/documents/upload",
        files={"file": ("clearance_report.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        data={"document_type": "Environmental Clearance", "access_level": "PUBLIC_PORTFOLIO"},
        headers=official_headers,
    )
    assert res_dup.status_code == 400

    # Status check
    st = client.get("/api/v1/assistant/status").json()
    assert st["indexed_documents"] >= 1
    assert st["total_indexed_vectors"] >= 1

    # Reindex
    res_re = client.post(f"/api/v1/assistant/documents/{doc_id}/reindex", headers=official_headers)
    assert res_re.status_code == 200
    assert res_re.json()["indexing_status"] == "INDEXED"

    # Delete and verify vectors purged
    res_del = client.delete(f"/api/v1/assistant/documents/{doc_id}", headers=official_headers)
    assert res_del.status_code == 204
    st_after = client.get("/api/v1/assistant/status").json()
    assert st_after["total_indexed_vectors"] == 0


def test_langgraph_routing_branches():
    doc_state = node_classify_intent({"user_query": "Summarize the DPR and inspection report"})
    assert doc_state["intent"] == "DOCUMENT_RAG"
    assert doc_state["needs_docs"] is True
    assert doc_state["needs_db"] is False

    db_state = node_classify_intent({"user_query": "How much budget has been spent so far?"})
    assert db_state["intent"] == "DATABASE_QUERY"
    assert db_state["needs_db"] is True
    assert db_state["needs_docs"] is False

    ml_state = node_classify_intent({"user_query": "What happens if deadline is extended by 60 days?"})
    assert ml_state["intent"] == "ML_PREDICTION"
    assert ml_state["needs_ml"] is True
    assert ml_state["deadline_extension_days"] == 60

    hybrid_state = node_classify_intent(
        {"user_query": "Why is this project at high risk according to its data and inspection reports?"}
    )
    assert hybrid_state["intent"] == "HYBRID_ANALYSIS"
    assert hybrid_state["needs_db"] is True
    assert hybrid_state["needs_docs"] is True
    assert hybrid_state["needs_ml"] is True


def test_workflow1_and_workflow3_hybrid_rag_with_mocked_ollama_and_auth(client):
    official_headers = _auth_headers(client, "pmo_lead", "GOVERNMENT_OFFICIAL")

    # Create a real project in the database
    p_res = client.post(
        "/api/v1/projects",
        json={
            "project_code": "RAG-HWY-01",
            "project_name": "Konkan Coastal Expressway",
            "sector": "Roads & Highways",
            "department": "MoRTH",
            "region": "Western",
            "implementing_agency": "NHAI",
            "approved_budget": 3500.0,
            "planned_start_date": "2023-01-01",
            "expected_completion_date": "2027-01-01",
            "actual_expenditure": 2400.0,
            "current_physical_progress": 38.0,
            "project_status": "DELAYED",
        },
    )
    assert p_res.status_code == 201
    proj_id = p_res.json()["id"]

    # Upload PDF DPR scoped to project with OFFICIAL_ONLY restriction
    pdf_bytes = _make_minimal_pdf(
        "Section 4 Land Acquisition: 22 km stretch in Ratnagiri faces forest clearance bottleneck and monsoon drainage delay."
    )
    up_res = client.post(
        "/api/v1/assistant/documents/upload",
        files={"file": ("konkan_dpr.pdf", pdf_bytes, "application/pdf")},
        data={
            "document_type": "DPR",
            "project_id": proj_id,
            "access_level": "OFFICIAL_ONLY",
        },
        headers=official_headers,
    )
    assert up_res.status_code == 201
    assert up_res.json()["indexing_status"] == "INDEXED"

    # Mock Ollama/Qwen response to verify full LangGraph + citation pipeline
    with (
        patch(
            "backend.app.agent.nodes.generate_with_ollama",
            return_value=OllamaGenerationResult(
                ok=True,
                content=(
                    "### Grounded Assessment for Konkan Coastal Expressway (RAG-HWY-01)\n"
                    "- **Structured Data**: INR 2,400 Cr spent against INR 3,500 Cr approved budget (38% physical progress).\n"
                    "- **DPR Document Evidence**: Ratnagiri 22 km stretch faces forest clearance bottleneck (konkan_dpr.pdf, p.1)."
                ),
                model="qwen2.5:3b",
            ),
        ),
        patch(
            "backend.app.services.assistant.check_ollama_status",
            return_value=OllamaStatus(connected=True, model_available=True, available_models=["qwen2.5:3b"]),
        ),
    ):
        # Workflow 1 & 3: Hybrid query combining DB + ML + Document RAG
        chat_res = client.post(
            "/api/v1/assistant/chat",
            json={
                "message": "Why is RAG-HWY-01 at high risk according to its data and DPR report?",
                "project_id": proj_id,
            },
            headers=official_headers,
        )
        assert chat_res.status_code == 200
        data = chat_res.json()
        assert data["status"] == "success"
        assert data["model"] == "qwen2.5:3b"
        assert data["ollama_available"] is True
        assert "search_documents" in data["tools_used"]
        assert "get_project_details" in data["tools_used"]
        assert "run_ml_prediction" in data["tools_used"]
        assert len(data["sources"]) >= 1
        assert data["sources"][0]["document_name"] == "konkan_dpr.pdf"
        assert data["sources"][0]["page_number"] == 1
        assert len(data["data_references"]) >= 1
        assert len(data["prediction_references"]) >= 1
        conv_id = data["conversation_id"]

        # Context continuity follow-up using pronoun "its"
        follow_res = client.post(
            "/api/v1/assistant/chat",
            json={
                "conversation_id": conv_id,
                "message": "What happens if its deadline is extended by 60 days?",
            },
            headers=official_headers,
        )
        assert follow_res.status_code == 200
        assert follow_res.json()["project_id"] == proj_id
        assert "run_ml_prediction" in follow_res.json()["tools_used"]

    # Verify anonymous caller CANNOT retrieve OFFICIAL_ONLY document
    with patch(
        "backend.app.agent.nodes.generate_with_ollama",
        return_value=OllamaGenerationResult(ok=False, error_detail="Offline"),
    ):
        anon_res = client.post(
            "/api/v1/assistant/chat",
            json={"message": "Summarize the Ratnagiri forest clearance DPR report"},
        )
        assert anon_res.status_code == 200
        assert len(anon_res.json()["sources"]) == 0


def test_ollama_failure_graceful_degradation_and_conversation_isolation(client):
    user_a = _auth_headers(client, "user_alpha", "GOVERNMENT_OFFICIAL")
    user_b = _auth_headers(client, "user_beta", "GOVERNMENT_OFFICIAL")

    p_res = client.post(
        "/api/v1/projects",
        json={
            "project_code": "OLLAMA-FAIL-01",
            "project_name": "Resilience Rail Link",
            "sector": "Railways",
            "department": "Ministry of Railways",
            "region": "Central",
            "implementing_agency": "RVNL",
            "approved_budget": 1800.0,
            "planned_start_date": "2023-06-01",
            "expected_completion_date": "2026-12-31",
            "actual_expenditure": 950.0,
            "current_physical_progress": 48.0,
        },
    )
    assert p_res.status_code == 201

    # Simulate Ollama unreachable -> must degrade transparently without crashing or using cloud LLMs
    with patch(
        "backend.app.agent.nodes.generate_with_ollama",
        return_value=OllamaGenerationResult(
            ok=False,
            model="qwen2.5:3b",
            error_detail="Ollama unreachable at http://ollama:11434",
        ),
    ):
        res = client.post(
            "/api/v1/assistant/chat",
            json={"message": "What is the current expenditure of OLLAMA-FAIL-01?"},
            headers=user_a,
        )
        assert res.status_code == 200
        body = res.json()
        assert body["ollama_available"] is False
        assert body["status"] == "degraded_ollama_unavailable"
        assert "950.00" in body["answer"]
        assert "Ollama" in body["answer"]
        conv_id = body["conversation_id"]

    # User A can list & view conversation
    list_a = client.get("/api/v1/assistant/conversations", headers=user_a)
    assert list_a.status_code == 200
    assert any(c["id"] == conv_id for c in list_a.json())

    # User B MUST NOT see or delete User A's conversation
    assert client.get(f"/api/v1/assistant/conversations/{conv_id}", headers=user_b).status_code == 403
    assert client.delete(f"/api/v1/assistant/conversations/{conv_id}", headers=user_b).status_code == 403

    # User A can delete own conversation
    assert client.delete(f"/api/v1/assistant/conversations/{conv_id}", headers=user_a).status_code == 204
