from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from unittest import TestCase
from uuid import uuid4

from fastapi.testclient import TestClient
from pydantic import ValidationError
from pymongo import MongoClient
from pymongo.errors import DuplicateKeyError

from app.main import app
from app.schemas.profile import ProfileInput, StudentProfile
from app.services.profiles import ensure_index, read_profile, save_profile


class ProfileSecurity(TestCase):
    def test_unauthenticated(self):
        with TestClient(app) as client:
            for method in ("GET", "PUT"):
                for headers in [{}, {"Authorization": "Bearer invalid"}]:
                    response = client.request(method, "/api/profile?uid=" + uuid4().hex,
                                              headers=headers, json={})
                    self.assertEqual(response.status_code, 401)
            response = client.options("/api/profile", headers={
                "Origin": "http://127.0.0.1:5173",
                "Access-Control-Request-Method": "PUT",
                "Access-Control-Request-Headers": "authorization,content-type",
            })
            self.assertEqual(response.status_code, 200)

    def test_rejects_overrides_and_invalid_input(self):
        fields = profile_fields()
        for key, value in [("uid", uuid4().hex), ("email", uuid4().hex),
                           ("onboardingComplete", True), ("createdAt", datetime.now()),
                           ("semester", 0), ("graduationYear", 0), ("course", ""),
                           ("careerGoal", ""), ("fullName", "   "), ("college", " ")]:
            with self.subTest(key=key), self.assertRaises(ValidationError):
                ProfileInput.model_validate({**fields, key: value})


def profile_fields():
    return dict(fullName=uuid4().hex, college=uuid4().hex, course="Other", semester=1,
                graduationYear=datetime.now().year, careerGoal="Undecided")


class ProfilePersistence(TestCase):
    def test_local_mongo_uid_isolation_and_concurrent_upsert(self):
        # Keep integration writes outside the application database.
        with MongoClient("mongodb://127.0.0.1:27017", tz_aware=True, timeoutMS=4000) as client:
            profiles = client.studentpulse_test.profile_integration
            first, second = uuid4().hex, uuid4().hex
            ensure_index(profiles)
            self.assertIsNone(read_profile(profiles, first))
            self.assertIsNone(read_profile(profiles, second))
            try:
                data = ProfileInput(**profile_fields())
                with ThreadPoolExecutor(max_workers=4) as pool:
                    results = list(pool.map(lambda _: save_profile(profiles, first, data), range(4)))
                self.assertEqual(profiles.count_documents({"uid": first}), 1)
                self.assertIsNone(read_profile(profiles, second))
                other = save_profile(profiles, second, ProfileInput(**profile_fields()))
                data.careerGoal = "Data Analyst"
                save_profile(profiles, first, data)
                saved = StudentProfile.model_validate(read_profile(profiles, first))
                self.assertTrue(saved.onboardingComplete)
                self.assertEqual(saved.uid, first)
                self.assertEqual(saved.careerGoal, data.careerGoal)
                self.assertEqual(saved.createdAt, results[0]["createdAt"])
                self.assertGreaterEqual(saved.updatedAt, saved.createdAt)
                self.assertEqual(read_profile(profiles, second), other)
                with self.assertRaises(DuplicateKeyError):
                    profiles.insert_one({"uid": first})
            finally:
                profiles.delete_many({"uid": {"$in": [first, second]}})
