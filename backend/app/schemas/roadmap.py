import re
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)


class Generate(StrictModel):
    reportId: str = Field(pattern=r"^[a-f0-9]{24}$")
    dailyMinutes: int = Field(ge=10, le=180)
    regenerate: bool = False


class Completion(StrictModel):
    completed: bool


Text = Annotated[str, StringConstraints(min_length=8, max_length=750)]
UNSUPPORTED = re.compile(
    r"https?://|www\.|\S+@\S+|<\s*/?\s*(script|iframe)|"
    r"\b(guarantee\w*|job[- ]ready|career[- ]ready|readiness|employability|"
    r"percentile|assessment score|your (?:score|grade|marks|accuracy|result)|"
    r"you (?:scored|failed|answered|got|missed|achieved|passed|will be hired))\b|"
    r"\d\s*(%|percent\b|out of\b)|\b\d+\s*/\s*\d+\b",
    re.IGNORECASE,
)


class Activity(StrictModel):
    topic: str = Field(min_length=1, max_length=70)
    insight: Text
    objective: Text
    exercise: Text
    minutes: int = Field(ge=5, le=180)
    criteria: Text
    reassessment: Text
    practiceKind: Literal["Concept", "Code output", "Practical task"]
    practice: Text
    hint: Text

    @field_validator("insight", "objective", "exercise", "criteria", "reassessment", "practice", "hint")
    @classmethod
    def instructional_text(cls, value):
        if UNSUPPORTED.search(value) or any(ord(c) < 32 and c not in "\n\t\r" for c in value):
            raise ValueError("Use instructional text only")
        return value


class GeneratedPlan(StrictModel):
    activities: list[Activity] = Field(min_length=1, max_length=5)
