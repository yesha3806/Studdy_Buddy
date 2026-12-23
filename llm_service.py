import json
import re
import requests
from config import Config
from services.text_optimizer import estimate_tokens


def _strip_code_fences(text: str) -> str:
    text = (text or "").strip()
    text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.I)
    text = re.sub(r"\s*```$", "", text)
    return text.strip()


def _parse_json_safely(text: str):
    cleaned = _strip_code_fences(text)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        # Try extracting outermost JSON object or array
        match = re.search(r"(\{.*\}|\[.*\])", cleaned, flags=re.S)
        if match:
            return json.loads(match.group(1))
        raise


def call_llm_json(system_prompt: str, user_prompt: str, max_output_tokens: int = 1000) -> dict:
    """
    Call the configured LLM API (Gemini or OpenAI-compatible) requesting compact JSON.
    Returns:
        {
            "data": <parsed json>,
            "tokens_used": int,
            "provider": "gemini" | "openai",
        }
    Raises RuntimeError if no provider is configured or the request fails.
    """
    provider = Config.active_llm_provider()
    if provider == "gemini":
        return _call_gemini_json(system_prompt, user_prompt, max_output_tokens)
    if provider == "openai":
        return _call_openai_json(system_prompt, user_prompt, max_output_tokens)
    raise RuntimeError("No LLM API key configured")


def _call_gemini_json(system_prompt: str, user_prompt: str, max_output_tokens: int) -> dict:
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{Config.GEMINI_MODEL}:generateContent?key={Config.GEMINI_API_KEY}"
    )
    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.4,
            "maxOutputTokens": max_output_tokens,
            "responseMimeType": "application/json",
        },
    }
    resp = requests.post(url, json=payload, timeout=45)
    if resp.status_code != 200:
        raise RuntimeError(f"Gemini API error ({resp.status_code}): {resp.text[:250]}")

    body = resp.json()
    candidates = body.get("candidates") or []
    if not candidates:
        raise RuntimeError("Gemini returned no candidates")
    parts = candidates[0].get("content", {}).get("parts", [])
    raw_text = "".join(p.get("text", "") for p in parts)
    data = _parse_json_safely(raw_text)

    usage = body.get("usageMetadata") or {}
    tokens_used = int(usage.get("totalTokenCount") or 0)
    if not tokens_used:
        tokens_used = estimate_tokens(system_prompt + user_prompt + raw_text)

    return {"data": data, "tokens_used": tokens_used, "provider": "gemini"}


def _call_openai_json(system_prompt: str, user_prompt: str, max_output_tokens: int) -> dict:
    url = f"{Config.OPENAI_BASE_URL}/chat/completions"
    headers = {
        "Authorization": f"Bearer {Config.OPENAI_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": Config.OPENAI_MODEL,
        "temperature": 0.4,
        "max_tokens": max_output_tokens,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    resp = requests.post(url, headers=headers, json=payload, timeout=45)
    if resp.status_code != 200:
        raise RuntimeError(f"OpenAI API error ({resp.status_code}): {resp.text[:250]}")

    body = resp.json()
    choices = body.get("choices") or []
    if not choices:
        raise RuntimeError("OpenAI returned no choices")
    raw_text = choices[0].get("message", {}).get("content", "")
    data = _parse_json_safely(raw_text)

    usage = body.get("usage") or {}
    tokens_used = int(usage.get("total_tokens") or 0)
    if not tokens_used:
        tokens_used = estimate_tokens(system_prompt + user_prompt + raw_text)

    return {"data": data, "tokens_used": tokens_used, "provider": "openai"}
