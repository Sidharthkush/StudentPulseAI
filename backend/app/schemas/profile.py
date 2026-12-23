from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


CareerGoal = Literal[
    "Full Stack Developer", "Frontend Developer", "Backend Developer",
    "Java Developer", "Python Developer", "Data Analyst", "AI/ML Engineer", "Undecided",
]


class GoalInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, strict=True)
    careerGoal: CareerGoal


class ProfileInput(GoalInput):
    fullName: str = Field(min_length=2, max_length=100)
    college: str = Field(min_length=2, max_length=180)
    course: Literal["BCA", "MCA", "B.Tech", "B.Sc", "Other"]
    specialization: str = Field(default="", max_length=100)
    semester: int = Field(ge=1, le=20)
    graduationYear: int = Field(ge=1900, le=2100)


class StudentProfile(ProfileInput):
    uid: str
    onboardingComplete: bool
    createdAt: datetime
    updatedAt: datetime
