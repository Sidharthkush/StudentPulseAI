"""Local Playwright transport for the real assessment routes, with no listening socket."""
import json
import sys
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pymongo import MongoClient

from app.api.assessments import router
from app.api.roadmaps import router as roadmap_router
from app.api.practice import router as practice_router
from app.services.ai import provider
from tests.test_roadmaps import OfflineProvider
from app.models.question_bank import ROLE, seed
from app.services.firebase import verified_uid


def main():
    uid = uuid4().hex
    test = FastAPI()
    test.include_router(router)
    test.include_router(roadmap_router)
    test.include_router(practice_router)
    offline = OfflineProvider()
    test.dependency_overrides[provider] = lambda: offline
    test.dependency_overrides[verified_uid] = lambda: uid
    with MongoClient("mongodb://127.0.0.1:27017", timeoutMS=8000, tz_aware=True) as mongo:
        db = test.state.db = mongo.studentpulse_test
        seed(db)
        try:
            db.student_profiles.insert_one({"uid": uid, "careerGoal": ROLE, "onboardingComplete": True})
            with TestClient(test) as client:
                for line in sys.stdin:
                    path, body = json.loads(line)
                    url = ("/api" if path.startswith(("/roadmaps", "/practice", "/mistakes", "/progress"))
                           else "/api/assessments") + path
                    if "/activities/" in path:
                        response = client.patch(url, json=body)
                    else:
                        response = client.get(url) if body is None else client.post(url, json=body)
                    response.raise_for_status()
                    print(response.text, flush=True)
        finally:
            db.practice_attempts.delete_many({"uid": uid})
            db.learning_roadmaps.delete_many({"uid": uid})
            db.assessment_sessions.delete_many({"uid": uid})
            db.student_profiles.delete_one({"uid": uid})


if __name__ == "__main__":
    main()
