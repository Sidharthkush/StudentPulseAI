from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=Path(__file__).resolve().parents[2] / ".env")
    mongodb_uri: SecretStr = SecretStr("mongodb://127.0.0.1:27017")
    mongodb_db_name: str = "studentpulse_ai"
    frontend_url: Literal["http://127.0.0.1:5173", "http://localhost:5173"] = "http://127.0.0.1:5173"
    firebase_project_id: str = ""
    google_application_credentials: str = ""
    gemini_api_key: SecretStr = SecretStr("")
    gemini_model: str = "gemini-3.1-flash-lite"
    assessment_limit: int = Field(default=9, ge=3, le=15, multiple_of=3)
    assessment_min_evidence: int = Field(default=3, ge=2, le=3)
    assessment_strong_pct: int = Field(default=75, ge=60, le=100)
    assessment_practice_pct: int = Field(default=40, ge=0, le=50)


settings = Settings()
