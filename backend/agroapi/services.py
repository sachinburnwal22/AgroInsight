import logging
import time

import requests
from django.conf import settings

logger = logging.getLogger(__name__)


FALLBACK_GEMINI_MODELS = (
    "gemini-3-flash-preview",
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-flash-latest",
)


def _request_gemini(model_name, api_version, prompt):
    url = (
        f"https://generativelanguage.googleapis.com/{api_version}/models/"
        f"{model_name}:generateContent"
    )
    return requests.post(
        url,
        params={"key": settings.GEMINI_API_KEY},
        json={"contents": [{"parts": [{"text": prompt}]}]},
        timeout=25,
    )


def generate_content(prompt):
    if not settings.GEMINI_API_KEY:
        return "AI Error: GEMINI_API_KEY is not configured on the backend."

    primary_model = settings.GEMINI_MODEL or "gemini-3-flash-preview"
    models_to_try = [(primary_model, "v1beta" if "preview" in primary_model else "v1")]
    for fallback_model in FALLBACK_GEMINI_MODELS:
        if fallback_model != primary_model:
            models_to_try.append((fallback_model, "v1beta"))

    for model_idx, (model_name, api_version) in enumerate(models_to_try):
        max_attempts = 2 if model_idx == 0 else 1
        for attempt in range(max_attempts):
            try:
                result = _request_gemini(model_name, api_version, prompt)
            except requests.RequestException as error:
                if attempt + 1 < max_attempts:
                    logger.warning(
                        "Gemini request failed for %s (%s); retrying once.",
                        model_name,
                        type(error).__name__,
                    )
                    time.sleep(1)
                    continue
                logger.warning(
                    "Gemini request failed for %s (%s).",
                    model_name,
                    type(error).__name__,
                )
                break

            if result.status_code in {429, 500, 502, 503, 504} and attempt + 1 < max_attempts:
                logger.warning(
                    "Gemini API returned HTTP %s for %s; retrying once.",
                    result.status_code,
                    model_name,
                )
                time.sleep(1)
                continue

            try:
                payload = result.json()
            except ValueError:
                payload = {}

            if result.ok:
                try:
                    return payload.get("candidates", [{}])[0].get("content", {}).get(
                        "parts", [{}]
                    )[0].get("text", "AI Response could not be parsed.")
                except (AttributeError, IndexError, TypeError):
                    logger.error("Gemini API returned an invalid success response.")
                    return "AI Error: AI response could not be parsed."

            provider_error = payload.get("error", {})
            provider_message = (
                provider_error.get("message", "")
                if isinstance(provider_error, dict)
                else ""
            )
            logger.warning(
                "Gemini API returned HTTP %s for %s: %s",
                result.status_code,
                model_name,
                provider_message[:300],
            )
            if result.status_code in {404, 429, 500, 502, 503, 504}:
                break
            return "AI Error: Failed to fetch from Gemini API."

    return "AI Error: Failed to fetch from Gemini API."


def fallback_ai(text, heading="AI Summary"):
    return f"### {heading} (English Fallback)\n\n{text}"
