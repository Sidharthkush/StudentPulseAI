from collections import defaultdict

from fastapi import HTTPException

from app.models.catalogue import VERSION
from app.models.question_bank import BANK, RESERVE, ROLE
from app.services.academics import percentage
from app.services.assessment import RANDOM, summary


def completed(db, uid):
    return list(db.assessment_sessions.find(
        {"uid": uid, "state": "completed"}
    ).sort([("completedAt", 1), ("_id", 1)]))


def topic_history(sessions):
    history = defaultdict(list)
    for session in sessions:
        for finding in session["analysis"]["topics"]:
            if finding["answered"]:
                history[finding["topic"]].append((session, finding))
    return history


def eligible(session, finding):
    return (session["role"] == ROLE and session["catalogue"] == VERSION
            and finding["status"] == "Needs practice"
            and finding["answered"] >= max(2, session["rules"]["minimum"]))


def matched_retest(db, uid, topic):
    history = topic_history(completed(db, uid)).get(topic)
    if not history or not eligible(*history[-1]):
        raise HTTPException(409, "This topic has no current practice gap with sufficient evidence.")
    baseline, _ = history[-1]
    attempts = [a for a in baseline["attempts"] if a["topic"] == topic]
    seen = set(db.practice_attempts.distinct("key", {"uid": uid, "topic": topic}))
    for session, _ in history:
        seen.update(a["key"] for a in session["attempts"])
    candidates = list(db.assessment_questions.find({
        "topic": topic, "role": ROLE, "catalogue": VERSION,
        "bank": {"$in": [BANK, RESERVE]}, "_id": {"$nin": list(seen)},
    }))
    keys = []
    for attempt in attempts:
        options = [q for q in candidates if q["difficulty"] == attempt["difficulty"]]
        if not options:
            raise HTTPException(409, "No fresh matched set remains for this topic. Continue with practice.")
        item = RANDOM.choice([q for q in options if q["bank"] == RESERVE] or options)
        keys.append(item["_id"])
        candidates.remove(item)
    return {"retestTopic": topic, "retestKeys": keys, "sourceId": str(baseline["_id"]),
            "limit": len(keys), "plan": [topic], "rules": baseline["rules"]}


def sample(session, finding):
    attempts = [a for a in session["attempts"] if a["topic"] == finding["topic"]]
    return {"id": str(session["_id"]), "date": session["completedAt"],
            "correct": finding["correct"], "answered": finding["answered"],
            "accuracy": finding["accuracy"], "status": finding["status"],
            "levels": [a["difficulty"] for a in attempts]}


def comparison(entries):
    latest, result = entries[-1]
    current = sample(latest, result)
    comparison = {"subject": result["subject"], "topic": result["topic"], "latest": current,
                  "initial": None, "delta": None, "canReassess": eligible(latest, result)}
    if result["answered"] < max(2, latest["rules"]["minimum"]):
        return comparison
    current_keys = {a["key"] for a in latest["attempts"] if a["topic"] == result["topic"]}
    for session, finding in entries[:-1]:
        if (session["role"] != latest["role"] or session["catalogue"] != latest["catalogue"]
                or finding["answered"] < max(2, session["rules"]["minimum"])):
            continue
        earlier = sample(session, finding)
        keys = {a["key"] for a in session["attempts"] if a["topic"] == result["topic"]}
        if earlier["levels"] == current["levels"] and keys.isdisjoint(current_keys):
            comparison["initial"] = earlier
            comparison["delta"] = round(current["accuracy"] - earlier["accuracy"], 2)
            break
    return comparison


def plan_progress(plan):
    activities = plan["activities"]
    done = sum(a["completed"] for a in activities)
    return {"id": str(plan["_id"]), "createdAt": plan["createdAt"], "done": done,
            "total": len(activities), "percentage": percentage(done, len(activities)) if activities else None,
            "next": next((a["topic"] for a in activities if not a["completed"]), None)}


def analytics(db, uid):
    sessions = completed(db, uid)
    plans = db.learning_roadmaps.find({"uid": uid}, {"activities.topic": 1,
        "activities.completed": 1, "createdAt": 1}).sort("createdAt", -1)
    practice = db.practice_attempts.find({"uid": uid, "answeredAt": {"$exists": True}},
        {"_id": 0, "topic": 1, "subject": 1, "difficulty": 1, "answeredAt": 1,
         "source": 1, "correct": 1, "response": 1, "prompt": 1}).sort("answeredAt", -1)
    return {"sessions": [{**summary(s), "subjects": s["analysis"]["subjects"],
                          "sourceId": s.get("sourceId")} for s in sessions],
            "topics": [comparison(entries) for entries in topic_history(sessions).values()],
            "plans": [plan_progress(p) for p in plans], "practice": list(practice)}
