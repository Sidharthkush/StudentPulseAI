import json
from datetime import UTC, datetime
from unittest import TestCase
from unittest.mock import patch
from uuid import uuid4

import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient
from google import genai
from pydantic import SecretStr
from pymongo import MongoClient

from app.api.roadmaps import router
from app.core.config import settings
from app.models.question_bank import ROLE
from app.services.ai import GeminiProvider, GenerationError, provider
from app.services.analysis import analyse
from app.services.firebase import verified_uid
from app.services.roadmaps import validated


def activity(topic="Joins"):
    return {
        "topic": topic, "minutes": 15,
        "insight": "A left join keeps unmatched records from the left table.",
        "objective": "Compare inner and left joins.",
        "exercise": "Create two tables and join them on a customer key.",
        "criteria": "Explain why one customer has a null order.",
        "reassessment": "Repeat the join with a different set of orders.",
        "practiceKind": "Practical task", "practice": f"Explain {topic} using an original example.",
        "hint": "Trace what happens with a missing match.",
    }


class OfflineProvider:
    name = "Offline test"
    model = "fixture"

    def __init__(self):
        self.requests = []

    def generate(self, brief):
        self.requests.append(brief)
        return json.dumps({"activities": [activity(t["topic"]) for t in brief["topics"]]})


class SdkTests(TestCase):
    def test_unconfigured(self):
        with patch.object(settings, "gemini_api_key", SecretStr("")):
            with self.assertRaises(GenerationError) as caught:
                GeminiProvider().generate({})
            self.assertEqual(caught.exception.status, 503)

    def test_sdk_request_and_errors_without_network(self):
        original = genai.Client
        captured = []
        def respond(request):
            captured.append(json.loads(request.content))
            if code == 0:
                raise httpx.ReadTimeout("timeout")
            if code == -1:
                raise httpx.ConnectError("offline")
            if code != 200:
                return httpx.Response(code, json={"error": {"code": code, "message": "private"}})
            return httpx.Response(200, json={"candidates": [{"content": {"role": "model",
                "parts": [{"text": json.dumps({"activities": [activity()]})}]}, "finishReason": "STOP"}]})

        def offline(**kwargs):
            kwargs["http_options"].client_args = {"transport": httpx.MockTransport(respond)}
            return original(**kwargs)

        brief = {"topics": [{"topic": "Joins"}], "dailyMinutes": 20}
        with patch.object(settings, "gemini_api_key", SecretStr(uuid4().hex)), patch.object(genai, "Client", offline):
            code = 200
            self.assertEqual(validated(brief, GeminiProvider().generate(brief))[0].topic, "Joins")
            config = captured[-1]["generationConfig"]
            self.assertEqual(config["responseMimeType"], "application/json")
            self.assertIn("responseJsonSchema", config)
            for code, expected in [(429, 429), (403, 503), (503, 503), (0, 504), (-1, 503)]:
                with self.subTest(code=code), self.assertRaises(GenerationError) as caught:
                    GeminiProvider().generate(brief)
                self.assertEqual(caught.exception.status, expected)
                self.assertNotIn("private", caught.exception.detail)
            self.assertEqual(len(captured), 6)

    def test_invalid_content(self):
        brief = {"topics": [{"topic": "Joins"}], "dailyMinutes": 30}
        for bad in ["invalid", "{}", '{"activities":[]}', json.dumps({"activities": [activity(), activity()]})]:
            with self.assertRaises(GenerationError):
                validated(brief, bad)
        for changes in [{"minutes": 31}, {"minutes": True}, {"topic": "Arrays"}, {"score": 5},
                        {"insight": "You scored 90%"}, {"criteria": "Guaranteed job-ready in a week"},
                        {"practiceKind": "Graded"}, {"practice": ""}]:
            with self.subTest(changes=changes), self.assertRaises(GenerationError):
                validated(brief, json.dumps({"activities": [activity() | changes]}))


class RoadmapTests(TestCase):
    def setUp(self):
        mongo = MongoClient("mongodb://127.0.0.1:27017", timeoutMS=5000, tz_aware=True)
        self.addCleanup(mongo.close)
        self.db = mongo.studentpulse_test
        self.uid = uuid4().hex
        self.ai = OfflineProvider()
        self.app = FastAPI()
        self.app.include_router(router)
        self.app.state.db = self.db
        self.app.dependency_overrides[verified_uid] = lambda: self.uid
        self.app.dependency_overrides[provider] = lambda: self.ai
        self.client = TestClient(self.app)
        self.base = "/api/roadmaps"
        for coll in (self.db.learning_roadmaps, self.db.assessment_sessions):
            self.addCleanup(coll.delete_many, {"uid": self.uid})
        self.addCleanup(self.db.roadmap_locks.delete_one, {"_id": self.uid})
        self.session = {
            "uid": self.uid, "state": "completed", "completedAt": datetime.now(UTC),
            "role": ROLE, "score": 0, "answered": 3, "catalogue": "1", "limit": 3,
            "marks": {"DBMS": 94}, "rules": {"minimum": 3, "strong": 75, "practice": 40},
            "attempts": [{"topic": "Joins", "subject": "DBMS", "correct": False,
                          "key": f"java-v1:Joins:{i}", "prompt": self.uid,
                          "difficulty": "Foundational"} for i in (2, 0, 1)],
        }
        self.session["analysis"] = analyse(self.session)
        self.db.assessment_sessions.insert_one(self.session)
        self.payload = {"reportId": str(self.session["_id"]), "dailyMinutes": 30}

    def test_library_cache_tracking_and_regeneration(self):
        self.assertEqual(self.client.get(self.base).json()["plans"], [])
        self.assertEqual(len(self.ai.requests), 0)
        result = self.client.post(self.base, json=self.payload)
        self.assertEqual(result.status_code, 200, result.text)
        plan = result.json()
        self.assertEqual(plan["activities"][0]["priority"], "Focus")
        self.assertNotIn(self.uid, json.dumps(self.ai.requests))
        self.assertNotIn(self.payload["reportId"], json.dumps(self.ai.requests))
        self.assertNotIn("marks", json.dumps(self.ai.requests))
        self.assertTrue(self.ai.requests[0]["topics"][0]["missedConcepts"])
        path = self.base + "/" + plan["id"]
        response = self.client.patch(path + "/activities/0", json={"completed": True})
        self.assertTrue(response.json()["activities"][0]["completed"])
        with TestClient(self.app) as fresh:
            self.assertTrue(fresh.get(path).json()["activities"][0]["completed"])
            self.assertEqual(fresh.post(self.base, json=self.payload).json()["id"], plan["id"])
        self.assertEqual(len(self.ai.requests), 1)
        version = self.client.post(self.base, json=self.payload | {"regenerate": True}).json()
        self.assertNotEqual(version["id"], plan["id"])
        self.assertFalse(version["activities"][0]["completed"])
        self.assertEqual(self.client.post(self.base, json=self.payload).json()["id"], version["id"])
        self.assertEqual(len(self.ai.requests), 2)
        self.assertEqual(len(self.client.get(self.base).json()["plans"]), 2)
        self.assertEqual(self.db.assessment_sessions.find_one({"uid": self.uid})["score"], 0)

    def test_access(self):
        path = self.base + "/" + self.client.post(self.base, json=self.payload).json()["id"]
        self.app.dependency_overrides[verified_uid] = lambda: uuid4().hex
        self.assertEqual(self.client.get(path).status_code, 404)
        self.assertEqual(self.client.get(self.base).json()["plans"], [])
        self.assertEqual(self.client.post(self.base, json=self.payload).status_code, 404)
        self.assertEqual(self.client.patch(path+"/activities/0", json={"completed": True}).status_code, 404)
        self.app.dependency_overrides.clear()
        self.assertEqual(self.client.get(self.base).status_code, 401)
        self.assertEqual(self.client.post(self.base, json=self.payload).status_code, 401)

    def test_fail_closed_and_preserve_saved_plan(self):
        for update in [{"uid": self.uid}, {"dailyMinutes": 0}, {"score": 2}]:
            self.assertEqual(self.client.post(self.base, json=self.payload | update).status_code, 422)
        saved = self.client.post(self.base, json=self.payload).json()
        with patch.object(self.ai, "generate", return_value="not JSON"):
            self.assertEqual(self.client.post(self.base, json=self.payload | {"regenerate": True}).status_code, 502)
        self.assertEqual(self.client.post(self.base, json=self.payload).json(), saved)
        self.assertEqual(self.db.learning_roadmaps.count_documents({"uid": self.uid}), 1)
        self.db.assessment_sessions.update_one({"uid": self.uid}, {"$set": {"state": "active"}})
        self.assertEqual(self.client.post(self.base, json=self.payload).status_code, 409)
