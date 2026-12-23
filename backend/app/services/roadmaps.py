from datetime import UTC, datetime, timedelta
from functools import lru_cache
from uuid import uuid4

from pymongo.errors import DuplicateKeyError
from pydantic import ValidationError

from app.models.question_bank import LEVELS, RESERVE, ROLE, TOPICS, questions
from app.schemas.roadmap import GeneratedPlan, Generate
from app.services.ai import GenerationError, LearningProvider

PRIORITIES = {"Needs practice": "Focus", "Developing": "Build",
              "Insufficient evidence": "Explore", "Strong": "Extend"}


@lru_cache(maxsize=1)
def concepts():
    # Curated material only. No raw database prompts, answers or user-provided text.
    return {item["_id"]: item["explanation"] for item in questions() + questions(RESERVE)}


def study_brief(session, minutes):
    if session["role"] != ROLE:
        raise GenerationError(422, "This report's career is not supported yet.")
    topics = []
    for result in session["analysis"]["topics"]:
        topic, status = result["topic"], result["status"]
        if not result["answered"] or topic not in TOPICS or status not in PRIORITIES:
            continue
        attempts = [a for a in session["attempts"] if a["topic"] == topic]
        misses = [concepts()[a["key"]] for a in attempts
                  if not a["correct"] and a["key"] in concepts()]
        level = {"Needs practice": "Foundational", "Developing": "Medium",
                 "Insufficient evidence": "Medium", "Strong": "Advanced"}[status]
        topics.append({
            "topic": topic, "subject": TOPICS[topic], "status": status,
            "level": level, "answered": int(result["answered"]), "correct": int(result["correct"]),
            "difficultyHistory": [
                {"level": a["difficulty"], "correct": bool(a["correct"])}
                for a in attempts if a["difficulty"] in LEVELS
            ],
            "missedConcepts": misses,
        })
    if not topics:
        raise GenerationError(422, "Complete an assessment with supported topics first.")
    topics.sort(key=lambda t: (list(PRIORITIES).index(t["status"]), t["correct"] / t["answered"]))
    return {"career": ROLE, "dailyMinutes": minutes, "topics": topics}


def validated(brief, raw):
    try:
        plan = GeneratedPlan.model_validate_json(raw)
        items = {a.topic: a for a in plan.activities}
        expected = {t["topic"] for t in brief["topics"]}
        if len(items) != len(plan.activities) or set(items) != expected:
            raise ValueError("Topic mismatch")
        if any(a.minutes > brief["dailyMinutes"] for a in plan.activities):
            raise ValueError("Time budget exceeded")
        if len({a.practice.casefold() for a in plan.activities}) != len(items):
            raise ValueError("Repeated practice prompt")
    except (ValidationError, TypeError, ValueError):
        raise GenerationError(502, "The generated plan didn't pass validation. No changes were saved.") from None
    return [items[t["topic"]] for t in brief["topics"]]


def generate(db, session, body: Generate, ai: LearningProvider):
    uid = session["uid"]
    match = {"uid": uid, "reportId": str(session["_id"]), "dailyMinutes": body.dailyMinutes}
    plans = db.learning_roadmaps
    plans.create_index([("uid", 1), ("reportId", 1), ("dailyMinutes", 1), ("createdAt", -1)])
    # One generation per account at a time, with a recoverable lease after a crash.
    now, ticket = datetime.now(UTC), uuid4().hex
    try:
        db.roadmap_locks.update_one(
            {"_id": uid, "until": {"$lte": now}},
            {"$set": {"ticket": ticket, "until": now + timedelta(minutes=2)}}, upsert=True,
        )
    except DuplicateKeyError:
        raise GenerationError(409, "A plan is already being generated. Check saved plans shortly.") from None
    try:
        if not body.regenerate:
            existing = plans.find_one(match, sort=[("createdAt", -1), ("_id", -1)])
            if existing:
                return existing
        brief = study_brief(session, body.dailyMinutes)
        items = validated(brief, ai.generate(brief))
        activities = []
        for evidence, item in zip(brief["topics"], items, strict=True):
            activities.append({
                **item.model_dump(), "completed": False, "priority": PRIORITIES[evidence["status"]],
                **{k: evidence[k] for k in ("subject", "status", "correct", "answered", "level")},
            })
        # BSON dates have millisecond precision. Keep fresh and cached payloads identical.
        created = datetime.now(UTC)
        doc = {**match, "createdAt": created.replace(microsecond=created.microsecond // 1000 * 1000),
               "role": session["role"],
               "provider": ai.name, "model": ai.model, "activities": activities}
        plans.insert_one(doc)
        return doc
    finally:
        db.roadmap_locks.delete_one({"_id": uid, "ticket": ticket})
