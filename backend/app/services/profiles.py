from datetime import UTC, datetime

from pymongo import ReturnDocument
from pymongo.collection import Collection
from pymongo.errors import DuplicateKeyError

from app.schemas.profile import ProfileInput


def ensure_index(profiles: Collection):
    profiles.create_index("uid", unique=True)


def read_profile(profiles: Collection, uid: str):
    return profiles.find_one({"uid": uid}, {"_id": False})


def save_profile(profiles: Collection, uid: str, profile: ProfileInput):
    now = datetime.now(UTC)
    update = {
        "$set": {**profile.model_dump(), "onboardingComplete": True, "updatedAt": now},
        "$setOnInsert": {"createdAt": now},
    }
    query = {"uid": uid}
    try:
        return profiles.find_one_and_update(
            query, update, upsert=True, projection={"_id": False},
            return_document=ReturnDocument.AFTER,
        )
    except DuplicateKeyError:
        # Another request for this UID inserted the first profile concurrently.
        return profiles.find_one_and_update(
            query, update, projection={"_id": False}, return_document=ReturnDocument.AFTER,
        )
