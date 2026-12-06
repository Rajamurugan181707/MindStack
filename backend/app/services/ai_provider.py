import json
import re
from typing import Optional
import httpx

from app.config import get_settings


class AIProviderService:
    """Unified LLM adapter with transparent local fallback when no API key is configured."""

    def __init__(self) -> None:
        self.settings = get_settings()

    def active_provider_info(self) -> tuple[bool, str, str]:
        pref = (self.settings.ai_provider or "auto").lower().strip()

        def has_gemini() -> bool:
            return bool(self.settings.gemini_api_key.strip())

        def has_openai() -> bool:
            return bool(self.settings.openai_api_key.strip())

        def has_anthropic() -> bool:
            return bool(self.settings.anthropic_api_key.strip())

        if pref == "gemini" and has_gemini():
            return True, "gemini", self.settings.gemini_model
        if pref == "openai" and has_openai():
            return True, "openai", self.settings.openai_model
        if pref == "anthropic" and has_anthropic():
            return True, "anthropic", self.settings.anthropic_model

        if pref == "auto":
            if has_gemini():
                return True, "gemini", self.settings.gemini_model
            if has_openai():
                return True, "openai", self.settings.openai_model
            if has_anthropic():
                return True, "anthropic", self.settings.anthropic_model

        return False, "local-fallback", "mindstack-extractive-nlp-v1"

    def get_status(self, embedding_provider: str, embedding_model: str) -> dict:
        available, provider, model = self.active_provider_info()
        db_engine = "PostgreSQL" if self.settings.database_url.startswith("postgres") else "SQLite (local dev)"
        if available:
            msg = f"Connected to {provider.capitalize()} ({model}) for generative AI features."
        else:
            msg = (
                "No external LLM API key is configured. MindStack is transparently using its "
                "built-in local NLP & vector-retrieval engine. Configure GEMINI_API_KEY, "
                "OPENAI_API_KEY, or ANTHROPIC_API_KEY in backend/.env to enable generative LLM synthesis."
            )
        return {
            "llm_available": available,
            "llm_provider": provider,
            "llm_model": model,
            "embedding_provider": embedding_provider,
            "embedding_model": embedding_model,
            "database_engine": db_engine,
            "transparency_message": msg,
        }

    def generate_text(
        self,
        system_prompt: str,
        user_prompt: str,
        allow_external: bool = True,
        temperature: float = 0.2,
        max_tokens: int = 1200,
    ) -> tuple[Optional[str], str]:
        """Returns (text_or_none, ai_mode). Never fabricates output if API fails."""
        available, provider, model = self.active_provider_info()
        if not allow_external or not available:
            return None, "local-nlp-fallback"

        try:
            if provider == "gemini":
                text = self._call_gemini(system_prompt, user_prompt, model, temperature, max_tokens)
                if text:
                    return text, f"gemini:{model}"
            elif provider == "openai":
                text = self._call_openai(system_prompt, user_prompt, model, temperature, max_tokens)
                if text:
                    return text, f"openai:{model}"
            elif provider == "anthropic":
                text = self._call_anthropic(system_prompt, user_prompt, model, temperature, max_tokens)
                if text:
                    return text, f"anthropic:{model}"
        except Exception:
            # Graceful, transparent fallback on network/quota/API errors
            return None, "local-nlp-fallback (external API unavailable)"

        return None, "local-nlp-fallback"

    def generate_json(
        self,
        system_prompt: str,
        user_prompt: str,
        allow_external: bool = True,
        temperature: float = 0.1,
        max_tokens: int = 1200,
    ) -> tuple[Optional[dict], str]:
        text, mode = self.generate_text(
            system_prompt=system_prompt + "\nReturn ONLY valid JSON without markdown fences.",
            user_prompt=user_prompt,
            allow_external=allow_external,
            temperature=temperature,
            max_tokens=max_tokens,
        )
        if not text:
            return None, mode
        cleaned = text.strip()
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
        try:
            return json.loads(cleaned), mode
        except json.JSONDecodeError:
            match = re.search(r"\{.*\}", cleaned, re.DOTALL)
            if match:
                try:
                    return json.loads(match.group(0)), mode
                except json.JSONDecodeError:
                    pass
        return None, "local-nlp-fallback"

    def _call_gemini(
        self, system_prompt: str, user_prompt: str, model: str, temperature: float, max_tokens: int
    ) -> Optional[str]:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        payload = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {"temperature": temperature, "maxOutputTokens": max_tokens},
        }
        with httpx.Client(timeout=25.0) as client:
            resp = client.post(url, params={"key": self.settings.gemini_api_key.strip()}, json=payload)
            resp.raise_for_status()
            data = resp.json()
            candidates = data.get("candidates") or []
            if candidates:
                parts = candidates[0].get("content", {}).get("parts", [])
                return "".join(p.get("text", "") for p in parts).strip() or None
        return None

    def _call_openai(
        self, system_prompt: str, user_prompt: str, model: str, temperature: float, max_tokens: int
    ) -> Optional[str]:
        url = "https://api.openai.com/v1/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.settings.openai_api_key.strip()}",
            "Content-Type": "application/json",
        }
        payload = {
            "model": model,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        with httpx.Client(timeout=25.0) as client:
            resp = client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
            choices = data.get("choices") or []
            if choices:
                return choices[0].get("message", {}).get("content", "").strip() or None
        return None

    def _call_anthropic(
        self, system_prompt: str, user_prompt: str, model: str, temperature: float, max_tokens: int
    ) -> Optional[str]:
        url = "https://api.anthropic.com/v1/messages"
        headers = {
            "x-api-key": self.settings.anthropic_api_key.strip(),
            "anthropic-version": "2023-06-01",
            "Content-Type": "application/json",
        }
        payload = {
            "model": model,
            "system": system_prompt,
            "temperature": temperature,
            "max_tokens": max_tokens,
            "messages": [{"role": "user", "content": user_prompt}],
        }
        with httpx.Client(timeout=25.0) as client:
            resp = client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
            content = data.get("content") or []
            texts = [c.get("text", "") for c in content if c.get("type") == "text"]
            return "".join(texts).strip() or None


ai_provider = AIProviderService()
