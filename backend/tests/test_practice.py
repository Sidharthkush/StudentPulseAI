from copy import deepcopy
from datetime import UTC, datetime
from unittest import TestCase
from unittest.mock import patch
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pymongo import MongoClient

from app.api.assessments import router as sessions
from app.api.practice import router
from app.api.roadmaps import router as roadmaps
from app.models.question_bank import ROLE, seed
from app.services.firebase import verified_uid
from app.services.progress import comparison, topic_history


class PracticeTests(TestCase):
    @classmethod
    def setUpClass(cls):
        mongo = MongoClient("mongodb://127.0.0.1:27017", timeoutMS=8000, tz_aware=True)
        cls.addClassCleanup(mongo.close)
        cls.db = mongo.studentpulse_test
        seed(cls.db)

    def setUp(self):
        self.uid, self.other = uuid4().hex, uuid4().hex
        self.app = FastAPI()
        for routes in [sessions, router, roadmaps]:
            self.app.include_router(routes)
        self.app.state.db = self.db
        self.client = TestClient(self.app)
        for name in ["assessment_sessions", "practice_attempts", "student_profiles", "learning_roadmaps"]:
            self.addCleanup(self.db[name].delete_many, {"uid": {"$in": [self.uid, self.other]}})
        self.db.student_profiles.insert_one({"uid": self.uid, "careerGoal": ROLE, "onboardingComplete": True})
        self.use(self.uid)

    def use(self, uid):
        self.app.dependency_overrides[verified_uid] = lambda: uid

    @patch("app.services.ai.provider")
    def test_ai_drill(self, provider):
        generate = provider.return_value.structured
        generate.return_value = '{"prompt":"Which index comes first?", "choices":["0","1","2"], "correctIndex":0,"explanation":"Java starts at zero."}'
        body = dict(topic="Arrays", difficulty="Medium", kind="Concept")
        item = self.post("practice/ai", **body)
        self.assertNotIn("correctIndex", item)
        self.assertNotIn("generated", item)
        answer = dict(questionId=item["id"], choice=item["choices"].index("0"))
        self.use(self.other)
        self.assertEqual(self.client.post("/api/practice/answer", json=answer).status_code, 404)
        self.use(self.uid)
        self.assertTrue(self.post("practice/answer", **answer)["correct"])
        self.assertEqual(self.client.post("/api/practice/answer", json=answer).status_code, 409)
        self.assertFalse(self.db.assessment_sessions.find_one({"uid": self.uid}))
        generate.return_value = "{}"
        bank = self.post("practice/ai", **body)
        self.assertIn("fallback", bank)
        self.assertEqual(bank["topic"], "Arrays")

    @patch("app.services.ai.provider")
    def test_tutor(self, provider):
        generate = provider.return_value.structured
        generate.return_value = '{"reply":"Example"}'
        body = dict(question="Java arrays?", language="Hinglish", history=[])
        self.assertEqual(self.post("tutor", **body), {"reply":"Example"})
        self.assertEqual(generate.call_args.args[1], {**body, "evidence":[]})
        generate.return_value = "{}"
        self.assertEqual(self.client.post("/api/tutor", json=body).status_code, 502)
        self.app.dependency_overrides.clear()
        self.assertEqual(self.client.post("/api/tutor", json=body).status_code, 401)

    def post(self, path, **body):
        response = self.client.post("/api/"+path, json=body)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def get(self, path):
        response = self.client.get("/api/"+path)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def payload(self, item, correct=False):
        row = self.db.assessment_questions.find_one({"prompt": item["prompt"]})
        index = item["choices"].index(row["answer"])
        return {"questionId": item["id"], "choice": index if correct else (index+1)%3}

    def complete(self, session, correct):
        path = "assessments/"+session["id"]
        for _ in range(3):
            session = self.post(path+"/answer", **self.payload(session["current"], correct))
        self.post(path+"/complete", answered=3)
        return self.get(path+"/report")

    def test_practice_and_notebook(self):
        question = self.post("practice/question", topic="Joins", difficulty="Medium")
        self.assertFalse({"key", "answer", "explanation"} & question.keys())
        body = self.payload(question)
        self.use(self.other)
        self.assertEqual(self.client.post("/api/practice/answer", json=body).status_code, 404)
        self.use(self.uid)
        self.assertEqual(self.client.post("/api/practice/answer", json=body | {"score": 1}).status_code, 422)
        self.assertFalse(self.post("practice/answer", **body)["correct"])
        self.assertEqual(self.client.post("/api/practice/answer", json=body).status_code, 409)
        entry = self.get("mistakes")[0]
        self.assertEqual(entry["history"][0]["answer"], question["choices"][body["choice"]])
        request = {"retry": entry["key"], "difficulty": "Medium", "topic": "Joins"}
        self.use(self.other)
        self.assertEqual(self.get("mistakes"), [])
        self.assertEqual(self.client.post("/api/practice/question", json=request).status_code, 404)
        self.use(self.uid)
        for correct in (False, True):
            retry = self.post("practice/question", **request)
            self.assertEqual(retry["prompt"], question["prompt"])
            self.assertEqual(self.post("practice/answer", **self.payload(retry, correct))["correct"], correct)
        notebook = self.get("mistakes")
        self.assertEqual(len(notebook), 1)
        self.assertEqual(len(notebook[0]["history"]), 3)
        self.assertTrue(notebook[0]["history"][0]["correct"])
        progress = self.get("progress")
        self.assertEqual(progress["sessions"], [])
        self.assertEqual(len(progress["practice"]), 3)

    def test_reassessment_and_preserved_history(self):
        first = self.post("assessments/start")
        topic = first["current"]["topic"]
        report = self.complete(first, False)
        self.assertEqual(len(self.get("mistakes")), 3)
        self.assertTrue(self.get("practice")["recommendations"][0]["canReassess"])
        self.use(self.other)
        self.assertEqual(self.get("progress")["sessions"], [])
        self.assertEqual(self.client.post("/api/assessments/reassess", json={"topic":topic}).status_code,409)
        self.use(self.uid)
        second = self.post("assessments/reassess", topic=topic)
        self.assertEqual(second["reassessment"], topic)
        self.assertEqual(self.get("assessments")["active"]["id"], second["id"])
        latest = self.complete(second, True)
        self.assertEqual(latest["score"], 3)
        self.assertEqual(self.get("assessments/"+first["id"]+"/report"), report)
        self.assertFalse({q["prompt"] for q in latest["review"]} & {q["prompt"] for q in report["review"]})
        progress = self.get("progress")
        self.assertEqual(progress["topics"][0]["delta"], 100)
        self.assertEqual(progress["topics"][0]["initial"]["levels"], progress["topics"][0]["latest"]["levels"])
        self.assertEqual(progress["sessions"][-1]["sourceId"], first["id"])
        previous, current = list(self.db.assessment_sessions.find({"uid": self.uid}).sort("completedAt", 1))
        for field in ("difficulty", "key", "catalogue"):
            altered = deepcopy(current)
            if field == "difficulty":
                altered["attempts"][0][field] = "Advanced"
            elif field == "key":
                altered["attempts"][0][field] = previous["attempts"][0][field]
            else:
                altered[field] = "different"
            self.assertIsNone(comparison(topic_history([previous, altered])[topic])["delta"])

    def test_roadmap_progress_and_ungraded_practice(self):
        activities = [{"topic": topic, "level":"Medium", "subject":"Java", "completed":False,
                       "practice":"Review the concept", "practiceKind":"Concept",
                       "criteria":"Explain it", "hint":"Trace object creation"} for topic in ["OOP","Inheritance"]]
        pid = str(self.db.learning_roadmaps.insert_one({
            "uid": self.uid, "createdAt": datetime.now(UTC), "role": ROLE, "dailyMinutes": 30,
            "provider": "Offline", "model": "fixture", "reportId": uuid4().hex,
            "activities": activities,
        }).inserted_id)
        url = "/api/roadmaps/"+pid+"/activities/0"
        self.assertEqual(self.client.patch(url,json={"completed":True}).status_code,200)
        data = self.get("progress")
        self.assertEqual(data["plans"][0]["percentage"],50)
        self.assertEqual(data["plans"][0]["next"],"Inheritance")
        form = dict(planId=pid, topic="OOP", requestId=str(uuid4()), response="My answer")
        self.use(self.other)
        self.assertEqual(self.client.post("/api/practice/reflection",json=form).status_code,404)
        self.assertEqual(self.get("progress")["plans"],[])
        self.use(self.uid)
        self.assertTrue(self.post("practice/reflection", **form)["hint"])
        self.assertEqual(self.client.post("/api/practice/reflection",json=form).status_code,409)
        self.assertIsNone(self.get("progress")["practice"][0]["correct"])
        self.assertEqual(self.get("progress")["topics"],[])
        self.assertEqual(self.get("mistakes"),[])

    def test_anonymous(self):
        self.app.dependency_overrides.clear()
        for url in ["practice","mistakes","progress"]:
            self.assertEqual(self.client.get("/api/"+url).status_code,401)
        for url in ["practice/question","practice/answer","practice/reflection","assessments/reassess"]:
            self.assertEqual(self.client.post("/api/"+url,json={}).status_code,401)
