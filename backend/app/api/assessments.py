from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field
from pymongo.errors import PyMongoError

from app.core.config import settings
from app.services import assessment as engine
from app.services.firebase import verified_uid

router = APIRouter(prefix="/api/assessments", tags=["assessments"])


class Submission(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    questionId: str = Field(min_length=32, max_length=32)
    choice: int = Field(ge=0, le=2)


class Completion(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    answered: int = Field(ge=1)


def owner(request: Request, response: Response, uid: str = Depends(verified_uid)):
    response.headers["Cache-Control"] = "no-store"
    db = request.app.state.db
    try:
        if not getattr(request.app.state, "assessment_ready", False):
            engine.prepare(db)
            request.app.state.assessment_ready = True
        yield db, uid
    except PyMongoError:
        raise HTTPException(503, "Assessment storage unavailable. Reload to check progress.") from None


@router.get("")
def index(context=Depends(owner)):
    db, uid = context
    sessions = db.assessment_sessions
    active = sessions.find_one({"uid": uid, "state": "active"})
    history = sessions.find({"uid": uid, "state": "completed"},
                            {"attempts": 0, "analysis": 0}).sort("completedAt", -1)
    return {"active": engine.view(active) if active else None,
            "reports": [engine.summary(doc) for doc in history],
            "limit": settings.assessment_limit}


@router.post("/start")
def start(context=Depends(owner)):
    return engine.view(engine.start(*context))


@router.post("/{session_id}/answer")
def submit(session_id: str, body: Submission, context=Depends(owner)):
    db, uid = context
    session = engine.owned(db, uid, session_id, "active")
    return engine.view(engine.answer(db, session, body.questionId, body.choice))


@router.post("/{session_id}/complete")
def complete(session_id: str, body: Completion, context=Depends(owner)):
    db, uid = context
    session = engine.owned(db, uid, session_id, "active")
    return engine.summary(engine.finish(db, session, body.answered))


@router.get("/{session_id}/report")
def report(session_id: str, context=Depends(owner)):
    return engine.report(engine.owned(*context, session_id, "completed"))
