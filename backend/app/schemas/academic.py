from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class AcademicInput(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)

    subject: str = Field(min_length=1, max_length=120)
    semester: int = Field(ge=1, le=20)
    obtained: float | None = Field(default=None, ge=0)
    maximum: float = Field(gt=0)

    @field_validator("subject", mode="before")
    @classmethod
    def normalize_spaces(cls, value):
        return " ".join(value.split()) if isinstance(value, str) else value

    @model_validator(mode="after")
    def validate_marks(self):
        if self.obtained is not None and self.obtained > self.maximum:
            raise ValueError("Obtained marks exceed maximum marks")
        return self


class AcademicRecord(AcademicInput):
    id: str
    percentage: float | None


class Overview(BaseModel):
    records: list[AcademicRecord]
    overall: float | None
