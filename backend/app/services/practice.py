from collections import defaultdict
from datetime import UTC, datetime

from fastapi import HTTPException
from pymongo import ReturnDocument

from app.models.question_bank import BANK, LEVELS, ROLE, TOPICS
from app.services.assessment import RANDOM, prepare_item, public_question
from app.services.progress import completed, topic_history, eligible


def home(db, uid):
    sessions = completed(db, uid)
    latest = sessions[-1] if sessions else None
    plans = db.learning_roadmaps
    plan = plans.find_one({"uid": uid}, sort=[("createdAt", -1), ("_id", -1)])
    suggestions = []
    for topic, entries in topic_history(sessions).items():
        session, finding = entries[-1]
        if finding["status"] not in ("Needs practice", "Developing"):
            continue
        suggestions.append({"topic": topic, "status": finding["status"],
                            "exercise": finding.get("exercise"), "reportId": str(session["_id"]),
                            "canReassess": eligible(session, finding)})
    suggestions.sort(key=lambda s: (s["status"] != "Needs practice", s["reportId"] != str(latest["_id"])))
    return {"topics": TOPICS, "levels": LEVELS, "recommendations": suggestions,
            "latest": str(latest["_id"]) if latest else None,
            "planId": str(plan["_id"]) if plan else None,
            "tasks": [{"topic": a["topic"], "kind": a["practiceKind"], "prompt": a["practice"]}
                      for a in plan["activities"]] if plan else []}


def notebook(db, uid):
    # Derive entries from immutable attempts, including sessions completed before Phase 7.
    grouped = defaultdict(list)
    for session in completed(db, uid):
        for a in session["attempts"]:
            grouped[a["key"]].append({
                "date": a["answeredAt"], "answer": a["choices"][a["selected"]],
                "correct": a["correct"], "source": "Reassessment" if session.get("retestTopic") else "Assessment",
            })
    for a in db.practice_attempts.find({"uid": uid, "key": {"$exists": True},
                                        "answeredAt": {"$exists": True}}):
        grouped[a["key"]].append({"date": a["answeredAt"], "answer": a["response"],
                                  "correct": a["correct"], "source": a["source"]})
    mistakes = [key for key, rows in grouped.items() if any(not r["correct"] for r in rows)]
    entries = []
    for q in db.assessment_questions.find({"_id": {"$in": mistakes}}):
        rows = sorted(grouped[q["_id"]], key=lambda r: r["date"], reverse=True)
        entries.append({"key": q["_id"], "history": rows,
                        **{k: q[k] for k in ("subject", "topic", "difficulty", "kind", "prompt",
                                             "answer", "explanation")}})
    return sorted(entries, key=lambda e: e["history"][0]["date"], reverse=True)


def issue(db, uid, topic, level, retry):
    if retry:
        if not any(entry["key"] == retry for entry in notebook(db, uid)):
            raise HTTPException(404, "Notebook entry not found.")
        question = db.assessment_questions.find_one({"_id": retry})
    else:
        if topic not in TOPICS or level not in LEVELS:
            raise HTTPException(422, "Select a valid topic and difficulty.")
        options = list(db.assessment_questions.find({"bank": BANK, "role": ROLE,
                                                     "topic": topic, "difficulty": level}))
        if not options:
            raise HTTPException(503, "Question bank unavailable.")
        previous = db.practice_attempts.find_one(
            {"uid": uid, "topic": topic, "difficulty": level, "key": {"$exists": True}},
            sort=[("_id", -1)])
        question = RANDOM.choice([q for q in options if not previous or previous["key"] != q["_id"]] or options)
    if not question:
        raise HTTPException(404, "Question unavailable.")
    item = prepare_item(question)
    db.practice_attempts.insert_one({**item, "uid": uid, "issuedAt": datetime.now(UTC),
                                     "source": "Retry" if retry else "Practice"})
    return public_question(item)


def submit(db, uid, question_id, choice):
    query = {"uid": uid, "id": question_id}
    row = db.practice_attempts.find_one(query)
    if not row:
        raise HTTPException(404, "Practice item not found.")
    question = row.get("generated") or db.assessment_questions.find_one({"_id": row["key"]})
    if not question:
        raise HTTPException(503, "Question unavailable.")
    selected = row["choices"][choice]
    correct = question["answer"] == selected
    updated = db.practice_attempts.find_one_and_update(
        {**query, "answeredAt": {"$exists": False}},
        {"$set": {"answeredAt": datetime.now(UTC), "response": selected, "correct": correct}},
        return_document=ReturnDocument.AFTER,
    )
    if not updated:
        raise HTTPException(409, "Already submitted. Check your practice history.")
    return {"correct": correct, "answer": question["answer"], "explanation": question["explanation"]}
