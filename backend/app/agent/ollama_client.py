import json
from dataclasses import dataclass, field
from typing import Dict, Iterator, List, Optional, Tuple
import httpx
from backend.app.core.config import settings


@dataclass
class OllamaStatus:
    connected: bool
    model_available: bool
    available_models: List[str] = field(default_factory=list)
    active_model: Optional[str] = None
    error_detail: Optional[str] = None


@dataclass
class OllamaGenerationResult:
    ok: bool
    content: str = ""
    model: str = ""
    error_detail: Optional[str] = None


def _model_matches(configured: str, available_tags: List[str]) -> bool:
    if not configured:
        return False
    cfg_low = configured.lower().strip()
    for tag in available_tags:
        t_low = tag.lower().strip()
        if t_low == cfg_low or t_low.startswith(f"{cfg_low}:") or cfg_low.split(":")[0] == t_low.split(":")[0] and ":" not in cfg_low:
            return True
    return False


def check_ollama_status(timeout_sec: float = 3.0) -> OllamaStatus:
    """
    Probe Ollama server connectivity and check whether the configured Qwen model is available.
    Never falls back silently to external cloud LLMs.
    """
    base_url = settings.OLLAMA_BASE_URL.rstrip("/")
    configured = settings.OLLAMA_MODEL
    try:
        with httpx.Client(timeout=timeout_sec, trust_env=False) as client:
            resp = client.get(f"{base_url}/api/tags")
            if resp.status_code != 200:
                return OllamaStatus(
                    connected=False,
                    model_available=False,
                    error_detail=f"Ollama returned HTTP {resp.status_code} at {base_url}.",
                )
            data = resp.json()
            models = [m.get("name", "") for m in data.get("models", []) if m.get("name")]
            has_primary = _model_matches(configured, models)
            fallback = (settings.OLLAMA_FALLBACK_MODEL or "").strip()
            has_fallback = bool(fallback) and _model_matches(fallback, models)

            if has_primary:
                active_model = configured
                has_model = True
                err = None
            elif has_fallback:
                active_model = fallback
                has_model = True
                err = f"Primary model '{configured}' is not pulled yet; using local Ollama fallback '{fallback}'."
            else:
                active_model = configured
                has_model = False
                err = f"Ollama is running, but model '{configured}' is not pulled. Run: ollama pull {configured}"

            return OllamaStatus(
                connected=True,
                model_available=has_model,
                available_models=models,
                active_model=active_model,
                error_detail=err,
            )
    except Exception as exc:
        return OllamaStatus(
            connected=False,
            model_available=False,
            error_detail=f"Ollama unreachable at {base_url}: {exc}",
        )


def _prepare_ollama_request(
    system_prompt: str,
    user_prompt: str,
    history: Optional[List[Dict[str, str]]],
    stream: bool,
) -> tuple[Optional[str], Optional[Dict[str, object]], Optional[str], Optional[str]]:
    """Validate provider + local model availability and construct the /api/chat payload."""
    if settings.LLM_PROVIDER != "ollama":
        return (
            None,
            None,
            settings.OLLAMA_MODEL,
            f"LLM_PROVIDER is set to '{settings.LLM_PROVIDER}', not 'ollama'.",
        )

    base_url = settings.OLLAMA_BASE_URL.rstrip("/")
    model_name = settings.OLLAMA_MODEL
    status = check_ollama_status(timeout_sec=2.5)
    if not status.connected:
        return None, None, model_name, status.error_detail or "Ollama service is unavailable."
    if not status.model_available:
        return None, None, model_name, status.error_detail or f"Model '{model_name}' is not installed in Ollama."

    model_name = status.active_model or model_name
    messages: List[Dict[str, str]] = [{"role": "system", "content": system_prompt}]
    if history:
        for turn in history[-6:]:
            role = turn.get("role", "user")
            content = (turn.get("content") or "").strip()
            if role in ("user", "assistant") and content:
                messages.append({"role": role, "content": content[:1200]})
    messages.append({"role": "user", "content": user_prompt})

    payload: Dict[str, object] = {
        "model": model_name,
        "messages": messages,
        "stream": stream,
        "keep_alive": "15m",
        "options": {
            "temperature": settings.OLLAMA_TEMPERATURE,
            "num_predict": 420,
            "num_ctx": 2048,
        },
    }
    return f"{base_url}/api/chat", payload, model_name, None


def generate_with_ollama(
    system_prompt: str,
    user_prompt: str,
    history: Optional[List[Dict[str, str]]] = None,
) -> OllamaGenerationResult:
    """
    Invoke Ollama /api/chat for local Qwen inference.
    Strictly preserves privacy (no external fallback) and enforces timeout & temperature limits.
    """
    endpoint, payload, model_name, err = _prepare_ollama_request(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        history=history,
        stream=False,
    )
    if err or not endpoint or not payload:
        return OllamaGenerationResult(ok=False, model=model_name or settings.OLLAMA_MODEL, error_detail=err)

    try:
        with httpx.Client(timeout=float(settings.OLLAMA_TIMEOUT), trust_env=False) as client:
            resp = client.post(endpoint, json=payload)
            if resp.status_code != 200:
                return OllamaGenerationResult(
                    ok=False,
                    model=model_name or settings.OLLAMA_MODEL,
                    error_detail=f"Ollama generation failed with HTTP {resp.status_code}: {resp.text[:200]}",
                )
            data = resp.json()
            text = (data.get("message", {}) or {}).get("content", "").strip()
            if not text:
                return OllamaGenerationResult(
                    ok=False,
                    model=model_name or settings.OLLAMA_MODEL,
                    error_detail="Ollama returned an empty response.",
                )
            return OllamaGenerationResult(ok=True, content=text, model=model_name or settings.OLLAMA_MODEL)
    except httpx.TimeoutException:
        return OllamaGenerationResult(
            ok=False,
            model=model_name or settings.OLLAMA_MODEL,
            error_detail=f"Ollama generation timed out after {settings.OLLAMA_TIMEOUT}s.",
        )
    except Exception as exc:
        return OllamaGenerationResult(
            ok=False,
            model=model_name or settings.OLLAMA_MODEL,
            error_detail=f"Ollama request error: {exc}",
        )


def stream_with_ollama(
    system_prompt: str,
    user_prompt: str,
    history: Optional[List[Dict[str, str]]] = None,
) -> Iterator[Tuple[str, str]]:
    """
    Stream local Ollama tokens via /api/chat.
    Yields ('start', model_name), ('token', delta_text), ('done', model_name), or ('error', detail).
    """
    endpoint, payload, model_name, err = _prepare_ollama_request(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        history=history,
        stream=True,
    )
    resolved_model = model_name or settings.OLLAMA_MODEL
    if err or not endpoint or not payload:
        yield ("error", err or "Ollama unavailable")
        return

    yield ("start", resolved_model)
    emitted = False
    try:
        with httpx.Client(timeout=float(settings.OLLAMA_TIMEOUT), trust_env=False) as client:
            with client.stream("POST", endpoint, json=payload) as resp:
                if resp.status_code != 200:
                    body = resp.read().decode("utf-8", errors="ignore")[:200]
                    yield ("error", f"Ollama generation failed with HTTP {resp.status_code}: {body}")
                    return
                for line in resp.iter_lines():
                    if not line:
                        continue
                    try:
                        chunk = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    delta = (chunk.get("message") or {}).get("content") or ""
                    if delta:
                        emitted = True
                        yield ("token", delta)
                    if chunk.get("done"):
                        break
        if not emitted:
            yield ("error", "Ollama returned an empty response.")
            return
        yield ("done", resolved_model)
    except httpx.TimeoutException:
        yield ("error", f"Ollama generation timed out after {settings.OLLAMA_TIMEOUT}s.")
    except Exception as exc:
        yield ("error", f"Ollama request error: {exc}")
