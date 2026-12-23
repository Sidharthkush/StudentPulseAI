from datetime import UTC, datetime

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from pymongo.errors import DuplicateKeyError

from app.api.assessments import Submission, owner
from app.services import assessment, coaching, practice
from app.services.progress import analytics, matched_retest

router = APIRouter(tags=["practice and progress"])


class Topic(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)
    topic: str = Field(min_length=1, max_length=80)


class RequestItem(Topic):
    difficulty: str = Field(max_length=30)
    retry: str | None = Field(default=None, min_length=1, max_length=150)


class Reflection(Topic):
    planId: str = Field(pattern="^[a-f0-9]{24}$")
    requestId: str = Field(pattern="^[a-f0-9-]{36}$")
    response: str = Field(min_length=1, max_length=3000)


@router.get("/api/practice")
def centre(context=Depends(owner)):
    return practice.home(*context)


@router.post("/api/practice/question")
def question(body: RequestItem, context=Depends(owner)):
    return practice.issue(*context, body.topic, body.difficulty, body.retry)


@router.post("/api/practice/ai")
def ai_question(body: coaching.Drill, context=Depends(owner)):
    return coaching.drill(*context, body)


@router.post("/api/tutor")
def ask(body: coaching.Chat, context=Depends(owner)):
    return coaching.tutor(*context, body)


@router.post("/api/practice/answer")
def answer(body: Submission, context=Depends(owner)):
    return practice.submit(*context, body.questionId, body.choice)


@router.post("/api/practice/reflection")
def reflection(body: Reflection, context=Depends(owner)):
    db, uid = context
    plan = db.learning_roadmaps.find_one({"uid": uid, "_id": ObjectId(body.planId)})
    item = next((a for a in plan["activities"] if a["topic"] == body.topic), None) if plan else None
    if not item:
        raise HTTPException(404, "Activity not found.")
    try:
        db.practice_attempts.insert_one({
            "_id": {"uid": uid, "request": body.requestId}, "uid": uid, "source": "Roadmap",
            "planId": body.planId, "topic": item["topic"], "difficulty": item["level"],
            "subject": item["subject"], "prompt": item["practice"], "response": body.response,
            "answeredAt": datetime.now(UTC), "correct": None,
        })
    except DuplicateKeyError:
        raise HTTPException(409, "Already saved. Check your practice history.") from None
    return {"hint": item["hint"], "criteria": item["criteria"]}


@router.get("/api/mistakes")
def mistakes(context=Depends(owner)):
    return practice.notebook(*context)


@router.get("/api/progress")
def progress(context=Depends(owner)):
    return analytics(*context)


@router.post("/api/assessments/reassess")
def reassess(body: Topic, context=Depends(owner)):
    return assessment.view(assessment.start(*context, retest=matched_retest(*context, body.topic)))
