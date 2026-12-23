from unittest import TestCase
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pymongo import MongoClient

from app.api.academics import router
from app.api.profiles import router as profiles
from app.services.firebase import verified_uid


class AcademicTests(TestCase):
    def setUp(self):
        self.owner, self.other = uuid4().hex, uuid4().hex
        self.fields = dict(subject="Custom " + uuid4().hex, semester=1, obtained=30, maximum=40)
        mongo = MongoClient("mongodb://127.0.0.1:27017", timeoutMS=4000, tz_aware=True)
        self.addCleanup(mongo.close)
        self.db = mongo.studentpulse_test
        for records in [self.db.student_profiles, self.db.academic_records]:
            self.addCleanup(records.delete_many, {"uid": {"$in": [self.owner, self.other]}})
        # Separate test application. Production Firebase dependencies remain unchanged.
        self.app = FastAPI()
        self.app.include_router(router)
        self.app.include_router(profiles)
        self.app.state.db = self.db
        self.app.state.profile_index_ready = self.app.state.academic_index_ready = False
        self.client = TestClient(self.app)
        self.url = "/api/academics"

    def as_user(self, uid):
        self.app.dependency_overrides[verified_uid] = lambda: uid

    def test_rejects_anonymous(self):
        for method, path in [("GET", ""), ("POST", ""), ("PUT", "/123"), ("DELETE", "/123")]:
            response = self.client.request(method, self.url + path, json=self.fields)
            self.assertEqual(response.status_code, 401)
        self.assertEqual(self.client.patch("/api/profile/goal", json={}).status_code, 401)

    def test_validation_and_duplicates(self):
        self.as_user(self.owner)
        for changes in [dict(maximum=0), dict(maximum=-1), dict(obtained=-1), dict(obtained=41),
                        dict(subject="  "), dict(semester=0), dict(uid=self.other), dict(percentage=90)]:
            self.assertEqual(self.client.post(self.url, json=self.fields | changes).status_code, 422)
        self.assertEqual(self.client.post(self.url, json=self.fields).status_code, 201)
        duplicate = self.fields | dict(subject="  " + self.fields["subject"].upper().replace(" ", "   "))
        self.assertEqual(self.client.post(self.url, json=duplicate).status_code, 409)
        second = self.client.post(self.url, json=self.fields | dict(semester=2)).json()
        self.assertEqual(self.client.put(self.url + "/" + second["id"], json=self.fields).status_code, 409)

    def test_crud_weighting_refresh_and_ownership(self):
        self.as_user(self.owner)
        self.assertEqual(self.client.get(self.url).json(), {"records": [], "overall": None})
        row = self.client.post(self.url, json=self.fields).json()
        self.assertEqual(row["percentage"], 75)
        url = self.url + "/" + row["id"]
        pending = self.client.post(self.url, json=self.fields | dict(semester=2, obtained=None)).json()
        self.assertIsNone(pending["percentage"])
        self.assertEqual(self.client.get(self.url).json()["overall"], 75)
        self.client.post(self.url, json=self.fields | dict(semester=3, obtained=0, maximum=60))
        self.assertEqual(self.client.get(self.url).json()["overall"], 30)
        self.as_user(self.other)
        self.assertEqual(self.client.get(self.url + "?uid=" + self.owner).json()["records"], [])
        self.assertEqual(self.client.put(url, json=self.fields).status_code, 404)
        self.assertEqual(self.client.delete(url).status_code, 404)
        self.assertEqual(self.client.post(self.url, json=self.fields).status_code, 201)
        self.as_user(self.owner)
        edited = self.client.put(url, json=self.fields | dict(obtained=1, maximum=3)).json()
        self.assertEqual(edited["percentage"], 33.33)
        with TestClient(self.app) as fresh:
            self.assertEqual(fresh.get(self.url).json()["overall"], 1.59)
            self.assertEqual(fresh.delete(url).status_code, 204)
            self.assertEqual(fresh.delete(url).status_code, 404)
            self.assertEqual(fresh.get(self.url).json()["overall"], 0)

    def test_catalogue_and_isolated_goal_update(self):
        self.as_user(self.owner)
        self.client.put("/api/profile", json=dict(fullName=self.owner, college=uuid4().hex,
                        course="Other", semester=1, graduationYear=2030, careerGoal="Undecided"))
        self.client.post(self.url, json=self.fields)
        original = self.client.get(self.url).json()
        catalogue = self.client.get("/api/profile/catalogue").json()
        self.assertEqual(set(catalogue["roles"]["Java Developer"]), {"Java", "DSA", "DBMS"})
        self.assertIsNone(catalogue["roles"]["Python Developer"])
        self.assertTrue(catalogue["version"])
        update = {"careerGoal": "Java Developer"}
        self.as_user(self.other)
        self.assertEqual(self.client.patch("/api/profile/goal", json=update).status_code, 404)
        self.as_user(self.owner)
        self.assertEqual(self.client.patch("/api/profile/goal", json=update | {"uid": self.other}).status_code, 422)
        self.assertEqual(self.client.patch("/api/profile/goal", json=update).status_code, 200)
        self.assertEqual(self.client.get("/api/profile").json()["careerGoal"], "Java Developer")
        self.assertEqual(self.client.get(self.url).json(), original)
