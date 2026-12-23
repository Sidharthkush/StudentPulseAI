"""Provider boundary for study briefs, practice questions and tutor messages."""
import json
import os
from typing import Protocol

import httpx
from google import genai
from pydantic import BaseModel
from google.genai import errors, types

from app.core.config import settings
from app.schemas.roadmap import GeneratedPlan


class GenerationError(Exception):
    def __init__(self, status: int, detail: str):
        super().__init__(detail)
        self.status = status
        self.detail = detail


class LearningProvider(Protocol):
    name: str
    model: str

    def generate(self, brief: dict) -> str: ...

    def structured(self, instructions: str, brief: dict, schema: type[BaseModel]) -> str: ...


INSTRUCTIONS = """Create a concise English study plan for the supplied career and assessment topics.
Return JSON with exactly one activity for each supplied topic, copying its name exactly.
Use only the supplied evidence. Do not restate scores, assign labels, claim student outcomes,
estimate readiness or promise employment. Do not include personal data, URLs or markdown.
In insight, explain a specific principle illustrated by the missed concepts without assuming
why the learner chose an answer. For Strong explain a demonstrated strength. For Insufficient
evidence ask the learner to explore the topic without diagnosing a weakness.
Each activity must fit one study day of dailyMinutes or less, at least 5 minutes. Give a concrete
objective, hands-on exercise, observable completion criteria and a new reassessment task.
Use difficultyHistory to adapt the activity to the suggested level, with easier scaffolding
for repeated errors. Add a distinct ungraded practice prompt and useful hint.
Use Code output with a short valid snippet for Java where suitable, Concept questions for theory,
and Practical task for SQL. Use plain text and new examples. Keep each field under 400 characters."""


class GeminiProvider:
    name = "Gemini"

    def __init__(self):
        self.model = settings.gemini_model.strip()

    def generate(self, brief: dict) -> str:
        return self.structured(INSTRUCTIONS, brief, GeneratedPlan)

    def structured(self, instructions: str, brief: dict, schema: type[BaseModel]) -> str:
        key = settings.gemini_api_key.get_secret_value().strip()
        if not key or not self.model:
            raise GenerationError(503, "Gemini is not configured. Saved plans are still available.")
        try:
            options = types.HttpOptions(timeout=45000, retry_options=types.HttpRetryOptions(attempts=1))
            if os.getenv("STUDENTPULSE_IPV4") == "1":
                options.client_args = {"transport": httpx.HTTPTransport(local_address="0.0.0.0")}
            with genai.Client(api_key=key, vertexai=False, http_options=options) as client:
                response = client.models.generate_content(
                    model=self.model,
                    contents=json.dumps(brief, ensure_ascii=False),
                    config=types.GenerateContentConfig(
                        system_instruction=instructions,
                        response_mime_type="application/json",
                        response_json_schema=schema.model_json_schema(),
                        max_output_tokens=6500,
                    ),
                )
                text = response.text
        except errors.APIError as exc:
            if exc.code == 429:
                raise GenerationError(429, "Gemini rate limit or quota reached. Try again later.") from None
            if exc.code in (408, 504):
                raise GenerationError(504, "Gemini timed out. Please try again later.") from None
            if exc.code in (400, 401, 403, 404):
                raise GenerationError(503, "Gemini rejected this request. Check the backend key and model.") from None
            raise GenerationError(503, "Gemini is temporarily unavailable.") from None
        except (httpx.TimeoutException, TimeoutError):
            raise GenerationError(504, "Gemini timed out. Please try again later.") from None
        except (httpx.HTTPError, OSError):
            raise GenerationError(503, "Could not reach Gemini. Check the network and try again.") from None
        except Exception:
            # SDK exceptions may include credentials or provider response bodies.
            raise GenerationError(502, "Gemini did not return a usable response.") from None
        if not text:
            raise GenerationError(502, "Gemini returned no content. Please try again.")
        return text


def provider() -> LearningProvider:
    return GeminiProvider()
