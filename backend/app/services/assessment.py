from datetime import UTC, datetime
from secrets import SystemRandom, token_hex

from bson import ObjectId
from fastapi import HTTPException
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.core.config import settings
from app.models.catalogue import VERSION
from app.models.question_bank import BANK, LEVELS, ROLE, TOPICS
from app.services.analysis import analyse, marks_snapshot

# Three different items per topic leave room for a recovery or a second challenge.
FIRST = {"Java": "Polymorphism", "DSA": "Arrays", "DBMS": "Joins"}
RANDOM = SystemRandom()


def prepare(db):
    sessions = db.assessment_sessions
    sessions.create_index("uid", unique=True, partialFilterExpression={"state": "active"},
                          name="one_active_assessment")
    sessions.create_index([("uid", 1), ("completedAt", -1)])
    db.practice_attempts.create_index([("uid", 1), ("answeredAt", -1)])
    db.practice_attempts.create_index([("uid", 1), ("id", 1)], unique=True,
                                      partialFilterExpression={"id": {"$exists": True}})


def plan(marks, previous, limit):
    subjects = sorted(marks, key=lambda s: (marks[s] is None, marks[s]))
    result = []
    for i in range(limit // 3):
        subject = subjects[i % len(subjects)]
        candidates = [t for t, parent in TOPICS.items() if parent == subject and t not in result]
        # Rotate towards the least sampled topics across completed assessments.
        result.append(min(candidates, key=lambda t: (previous.get(t, 0), t != FIRST[subject])))
    return result


def next_item(db, session, attempts):
    if len(attempts) == session["limit"]:
        return None
    if session.get("retestKeys"):
        item = db.assessment_questions.find_one({"_id": session["retestKeys"][len(attempts)]})
        if not item:
            raise HTTPException(503, "Reassessment question unavailable.")
        return prepare_item(item)
    topic = session["plan"][len(attempts) // 3]
    level = 1
    if len(attempts) % 3:
        last = attempts[-1]
        delta = 1 if last["correct"] else -1
        level = min(2, max(0, LEVELS.index(last["difficulty"]) + delta))
    query = {"bank": session["bank"], "role": session["role"], "topic": topic,
             "difficulty": LEVELS[level], "_id": {"$nin": [a["key"] for a in attempts]}}
    items = list(db.assessment_questions.find(query))
    if not items:
        raise HTTPException(503, "Question bank incomplete. Check the seed script.")
    return prepare_item(RANDOM.choice(items))


def prepare_item(item):
    RANDOM.shuffle(item["choices"])
    return {"id": token_hex(16), "key": item["_id"], "choices": item["choices"],
            **{k: item[k] for k in ("topic", "subject", "difficulty", "kind", "prompt")}}


def public_question(item):
    return {k: item[k] for k in ("id", "topic", "subject", "difficulty", "kind", "prompt", "choices")}


def view(session):
    # Positive field selection keeps scoring, feedback and internal keys off the wire.
    return {"id": str(session["_id"]), "role": session["role"], "limit": session["limit"],
            "reassessment": session.get("retestTopic"),
            "current": public_question(session["current"]) if session["current"] else None,
            "history": [{**public_question(a), "selected": a["selected"]} for a in session["attempts"]]}


def start(db, uid, retest=None):
    sessions = db.assessment_sessions
    active = {"uid": uid, "state": "active"}
    existing = sessions.find_one(active)
    if existing:
        if retest:
            raise HTTPException(409, "Finish your active assessment before reassessing.")
        return existing
    profile = db.student_profiles.find_one({"uid": uid, "onboardingComplete": True})
    if not profile or profile["careerGoal"] != ROLE:
        raise HTTPException(409, "Select Java Developer in Career goals before starting.")
    marks = marks_snapshot(db.academic_records.find({"uid": uid}))
    counts = sessions.aggregate([
        {"$match": {"uid": uid, "role": ROLE, "state": "completed"}},
        {"$unwind": "$attempts"},
        {"$group": {"_id": "$attempts.topic", "count": {"$sum": 1}}},
    ])
    previous = {row["_id"]: row["count"] for row in counts}
    limit = settings.assessment_limit
    session = {**active, "role": ROLE, "bank": BANK, "catalogue": VERSION,
               "createdAt": datetime.now(UTC), "attempts": [], "answered": 0, "score": 0,
               "limit": limit, "marks": marks, "plan": plan(marks, previous, limit),
               "rules": {"minimum": settings.assessment_min_evidence,
                         "strong": settings.assessment_strong_pct,
                         "practice": settings.assessment_practice_pct}}
    if retest:
        session.update(retest)
    session["current"] = next_item(db, session, [])
    try:
        sessions.insert_one(session)
    except DuplicateKeyError:
        winner = sessions.find_one(active)
        if retest or not winner:
            raise HTTPException(409, "Session changed. Reload the assessment.") from None
        return winner
    return session


def owned(db, uid, session_id, state):
    if ObjectId.is_valid(session_id):
        session = db.assessment_sessions.find_one({"_id": ObjectId(session_id), "uid": uid})
        if session:
            if session["state"] != state:
                raise HTTPException(409, "The session has changed. Reload the page.")
            return session
    raise HTTPException(404, "Assessment not found.")


def update(db, session, changes):
    # Atomic compare-and-set rejects a second answer or a simultaneous completion.
    query = {k: session[k] for k in ("_id", "uid", "state", "answered")}
    updated = db.assessment_sessions.find_one_and_update(
        query, changes, return_document=ReturnDocument.AFTER
    )
    if not updated:
        raise HTTPException(409, "Already submitted. Reload to see the saved session.")
    return updated


def answer(db, session, question_id, choice):
    current = session["current"]
    if not current or current["id"] != question_id:
        raise HTTPException(409, "This question is no longer active.")
    question = db.assessment_questions.find_one({"_id": current["key"]})
    if not question:
        raise HTTPException(503, "Question unavailable.")
    selected = current["choices"][choice]
    correct = selected == question["answer"]
    attempt = {**current, "selected": choice, "correct": correct,
               "explanation": question["explanation"], "answeredAt": datetime.now(UTC)}
    following = next_item(db, session, [*session["attempts"], attempt])
    return update(db, session, {"$push": {"attempts": attempt},
                                "$inc": {"answered": 1, "score": int(correct)},
                                "$set": {"current": following}})


def finish(db, session, answered):
    if not answered or answered != session["answered"]:
        raise HTTPException(409, "Review the saved answers before finishing.")
    if session.get("retestKeys") and answered != session["limit"]:
        raise HTTPException(409, "Complete all matched questions for this reassessment.")
    return update(db, session, {"$set": {
        "state": "completed", "completedAt": datetime.now(UTC),
        "current": None, "analysis": analyse(session),
    }})


def summary(session):
    return {"id": str(session["_id"]), "reassessment": session.get("retestTopic"), **{k: session[k] for k in (
        "role", "limit", "score", "answered", "completedAt", "catalogue")}}


def report(session):
    return {**summary(session), **session["analysis"], "review": [
        {**public_question(a), "selected": a["selected"], "correct": a["correct"],
         "explanation": a["explanation"]} for a in session["attempts"]
    ]}
