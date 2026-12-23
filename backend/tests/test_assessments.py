import unittest
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from pymongo import MongoClient

from app.api.assessments import router
from app.core.config import settings
from app.models.question_bank import BANK, LEVELS, ROLE, seed
from app.services.analysis import finding, marks_snapshot
from app.services.firebase import verified_uid


class Evidence(unittest.TestCase):
    def test_thresholds(self):
        rules = {"minimum": 3, "strong": 75, "practice": 40}

        def result(*rows):
            attempts = [{"correct": correct, "difficulty": LEVELS[level]} for level, correct in rows]
            return finding(attempts, rules)["status"]

        self.assertEqual(result(), "Insufficient evidence")
        self.assertEqual(result((1, False)), "Insufficient evidence")
        self.assertEqual(result((1, False), (0, False), (0, True)), "Needs practice")
        self.assertEqual(result((1, True), (2, False), (1, False)), "Developing")
        self.assertEqual(result((1, True), (2, True), (2, True)), "Strong")
        rules["minimum"] = 2
        self.assertEqual(result((1, False), (0, False)), "Needs practice")

    def test_marks(self):
        rows = [{"subject": s, "obtained": n, "maximum": m} for s, n, m in [
            ("Core Java", 10, 50), ("Java", 40, 200), ("JavaScript", 100, 100),
            ("Database Management Systems", 99, 100), ("DSA", None, 100)]]
        self.assertEqual(marks_snapshot(rows), {"Java": 20, "DBMS": 99, "DSA": None})


class Sessions(unittest.TestCase):
    root = "/api/assessments"

    @classmethod
    def setUpClass(cls):
        client = MongoClient("mongodb://127.0.0.1:27017", timeoutMS=8000, tz_aware=True)
        cls.addClassCleanup(client.close)
        cls.db = client.studentpulse_test
        seed(cls.db)

    def setUp(self):
        self.uid = uuid4().hex
        self.other = uuid4().hex
        for collection in [self.db.student_profiles, self.db.academic_records, self.db.assessment_sessions]:
            self.addCleanup(collection.delete_many, {"uid": {"$in": [self.uid, self.other]}})
        self.db.student_profiles.insert_one({"uid": self.uid, "careerGoal": ROLE, "onboardingComplete": True})
        self.app = FastAPI()
        self.app.include_router(router)
        self.app.state.db = self.db
        self.client = TestClient(self.app)
        self.as_user(self.uid)

    def as_user(self, uid):
        self.app.dependency_overrides[verified_uid] = lambda: uid

    def start(self):
        response = self.client.post(self.root + "/start")
        self.assertEqual(response.status_code, 200, response.text)
        self.base = self.root + "/" + response.json()["id"]
        return response.json()

    def payload(self, question, correct):
        stored = self.db.assessment_questions.find_one({"bank": BANK, "prompt": question["prompt"]})
        index = question["choices"].index(stored["answer"])
        return {"questionId": question["id"], "choice": index if correct else (index+1) % 3}

    def test_seed_and_authorization(self):
        self.assertEqual(seed(self.db), 0)
        self.assertEqual(self.db.assessment_questions.count_documents({"bank": BANK}), 90)
        self.app.dependency_overrides.clear()
        self.assertEqual(self.client.post(self.root + "/start").status_code, 401)
        self.assertEqual(self.client.get(self.root).status_code, 401)
        self.as_user(self.other)
        self.assertEqual(self.client.post(self.root + "/start").status_code, 409)

    def test_conflicting_evidence_and_full_session(self):
        self.db.academic_records.insert_many([
            {"uid": self.uid, "subject": "DBMS", "semester": 1, "subjectKey": "dbms", "obtained": 95, "maximum": 100},
            {"uid": self.uid, "subject": "Java", "semester": 1, "subjectKey": "java", "obtained": 30, "maximum": 100}])
        session = self.start()
        self.assertEqual(session["current"]["subject"], "Java")
        self.assertEqual(self.start(), session)
        seen = set()
        for index in range(session["limit"]):
            q = session["current"]
            self.assertFalse({"answer", "correct", "explanation", "key"} & q.keys())
            self.assertNotIn(q["prompt"], seen)
            seen.add(q["prompt"])
            expected = 1 if index % 3 == 0 else (0 if q["subject"] == "DBMS" else 2)
            self.assertEqual(q["difficulty"], LEVELS[expected])
            response = self.client.post(self.base + "/answer", json=self.payload(q, q["subject"] != "DBMS"))
            self.assertEqual(response.status_code, 200)
            session = response.json()
            self.assertNotIn("correct", session["history"][-1])
        self.assertIsNone(session["current"])
        self.assertEqual(self.client.get(self.base + "/report").status_code, 409)
        finish = self.client.post(self.base + "/complete", json={"answered": len(seen)})
        self.assertEqual(finish.status_code, 200)
        self.assertEqual(self.client.post(self.base + "/complete", json={"answered": len(seen)}).status_code, 409)
        report = self.client.get(self.base + "/report").json()
        self.assertEqual(report["score"], sum(a["correct"] for a in report["review"]))
        self.assertTrue(all(a["explanation"] for a in report["review"]))
        if settings.assessment_limit >= 6:
            topics = {t["topic"]: t for t in report["topics"]}
            self.assertEqual(topics["Joins"]["status"], "Needs practice")
            self.assertIn("Joins", report["practice"])
            self.assertEqual(topics["Polymorphism"]["status"], "Strong")
        self.as_user(self.other)
        self.assertEqual(self.client.get(self.base + "/report").status_code, 404)
        self.assertEqual(self.client.get(self.root).json()["reports"], [])

    def test_atomic_replay_resume_and_early_finish(self):
        session = self.start()
        body = self.payload(session["current"], False)
        for patch in [{"choice": -1}, {"choice": 3}, {"choice": True}, {"score": 9}, {"uid": self.uid}]:
            self.assertEqual(self.client.post(self.base + "/answer", json=body | patch).status_code, 422)
        self.as_user(self.other)
        self.assertEqual(self.client.post(self.base + "/answer", json=body).status_code, 404)
        self.assertEqual(self.client.post(self.base + "/complete", json={"answered": 1}).status_code, 404)
        self.as_user(self.uid)
        with ThreadPoolExecutor(max_workers=2) as pool:
            statuses = list(pool.map(lambda _: self.client.post(self.base + "/answer", json=body).status_code, range(2)))
        self.assertEqual(sorted(statuses), [200, 409])
        with TestClient(self.app) as fresh:
            active = fresh.get(self.root).json()["active"]
            self.assertEqual(len(active["history"]), 1)
            self.assertEqual(active["current"]["difficulty"], "Foundational")
            self.assertEqual(fresh.post(self.base + "/complete", json={"answered": 2}).status_code, 409)
            self.assertEqual(fresh.post(self.base + "/complete", json={"answered": 1}).status_code, 200)
            report = fresh.get(self.base + "/report").json()
        self.assertTrue(all(t["status"] == "Insufficient evidence" for t in report["topics"]))
        self.assertTrue(all(s["academic"] is None for s in report["subjects"]))
        self.assertEqual(report["practice"], [])
        self.assertEqual(report["score"], 0)
        self.assertNotEqual(self.start()["id"], session["id"])

