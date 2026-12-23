from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Path, Request, Response
from pymongo import ReturnDocument
from pymongo.errors import PyMongoError

from app.core.config import settings
from app.schemas.roadmap import Completion, Generate
from app.services.ai import GenerationError, LearningProvider, provider
from app.services.assessment import owned, summary
from app.services.firebase import verified_uid
from app.services.roadmaps import generate

router = APIRouter(prefix="/api/roadmaps", tags=["learning roadmaps"])


def owner(request: Request, response: Response, uid: str = Depends(verified_uid)):
    response.headers["Cache-Control"] = "no-store"
    try:
        yield request.app.state.db, uid
    except GenerationError as exc:
        raise HTTPException(exc.status, exc.detail) from None
    except PyMongoError:
        raise HTTPException(503, "Roadmap storage unavailable. Reload to check your plans.") from None


def selector(uid, plan_id):
    if not ObjectId.is_valid(plan_id):
        raise HTTPException(404, "Roadmap not found.")
    return {"uid": uid, "_id": ObjectId(plan_id)}


def metadata(doc):
    return {"id": str(doc["_id"]), **{key: doc[key] for key in (
        "reportId", "dailyMinutes", "createdAt", "role", "provider", "model")}}


def present(doc):
    if not doc:
        raise HTTPException(404, "Roadmap not found.")
    return {**metadata(doc), "activities": doc["activities"]}


@router.get("")
def library(context=Depends(owner)):
    db, uid = context
    reports = db.assessment_sessions.find(
        {"uid": uid, "state": "completed"}, {"attempts": 0, "analysis": 0}
    ).sort("completedAt", -1)
    plans = db.learning_roadmaps.find({"uid": uid}, {"activities": 0}).sort([("createdAt", -1), ("_id", -1)])
    return {"reports": [summary(s) for s in reports], "plans": [metadata(doc) for doc in plans],
            "configured": bool(settings.gemini_api_key.get_secret_value().strip()
                               and settings.gemini_model.strip())}


@router.post("")
def create(body: Generate, context=Depends(owner), ai: LearningProvider = Depends(provider)):
    db, uid = context
    session = owned(db, uid, body.reportId, "completed")
    return present(generate(db, session, body, ai))


@router.get("/{plan_id}")
def read(plan_id: str, context=Depends(owner)):
    db, uid = context
    return present(db.learning_roadmaps.find_one(selector(uid, plan_id)))


@router.patch("/{plan_id}/activities/{index}")
def toggle(plan_id: str, body: Completion, index: int = Path(ge=0, le=4), context=Depends(owner)):
    db, uid = context
    field = f"activities.{index}.completed"
    doc = db.learning_roadmaps.find_one_and_update(
        {**selector(uid, plan_id), field: {"$exists": True}},
        {"$set": {field: body.completed}}, return_document=ReturnDocument.AFTER,
    )
    return present(doc)
