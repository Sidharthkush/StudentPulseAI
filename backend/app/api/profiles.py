from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pymongo import ReturnDocument
from pymongo.errors import PyMongoError

from app.models.catalogue import CATALOGUE
from app.schemas.profile import GoalInput, ProfileInput, StudentProfile
from app.services.firebase import verified_uid
from app.services.profiles import ensure_index, read_profile, save_profile

router = APIRouter(prefix="/api/profile", tags=["student profile"])


def collection(request: Request, response: Response, uid: str = Depends(verified_uid)):
    response.headers["Cache-Control"] = "no-store"
    profiles = request.app.state.db.student_profiles
    try:
        if not request.app.state.profile_index_ready:
            ensure_index(profiles)
            request.app.state.profile_index_ready = True
        yield profiles
    except PyMongoError:
        raise HTTPException(503, "Profile storage unavailable.") from None


@router.get("")
def get_profile(uid: str = Depends(verified_uid), profiles=Depends(collection)) -> StudentProfile | None:
    return read_profile(profiles, uid)


@router.put("")
def put_profile(profile: ProfileInput, uid: str = Depends(verified_uid),
                profiles=Depends(collection)) -> StudentProfile:
    return save_profile(profiles, uid, profile)


@router.get("/catalogue")
def catalogue(uid: str = Depends(verified_uid)):
    return CATALOGUE


@router.patch("/goal")
def change_goal(fields: GoalInput, uid: str = Depends(verified_uid),
                profiles=Depends(collection)) -> StudentProfile:
    profile = profiles.find_one_and_update(
        {"uid": uid, "onboardingComplete": True},
        {"$set": {"careerGoal": fields.careerGoal, "updatedAt": datetime.now(UTC)}},
        projection={"_id": False}, return_document=ReturnDocument.AFTER,
    )
    if profile is None:
        raise HTTPException(404, "Complete your profile first.")
    return profile
