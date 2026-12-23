from pathlib import Path

from pymongo import UpdateOne

from app.models.catalogue import SUBJECTS, VERSION

ROLE = "Java Developer"
BANK = "java-v1"
RESERVE = "java-review-v1"
LEVELS = ("Foundational", "Medium", "Advanced")
TOPICS = {
    topic: subject
    for subject, skills in SUBJECTS[ROLE].items()
    for topics in skills.values() for topic in topics
}


def questions(bank=BANK):
    counts = dict.fromkeys(TOPICS, 0)
    topic = None
    rows = []
    path = Path(__file__).with_name("java_v1.txt" if bank == BANK else "java_review_v1.txt")
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line or line.startswith("#"):
            continue
        if line.startswith("["):
            topic = line[1:-1]
            continue
        kind, prompt, answer, second, third, explanation = line.split("|")
        index = counts[topic]
        counts[topic] += 1
        choices = [answer, second, third]
        if len(set(choices)) != 3 or not all([*choices, prompt, explanation]):
            raise ValueError(f"Invalid question in {topic}")
        rows.append({
            "_id": f"{bank}:{topic}:{index}", "bank": bank, "role": ROLE,
            "catalogue": VERSION, "topic": topic, "subject": TOPICS[topic],
            "difficulty": LEVELS[index // 2], "kind": kind,
            "prompt": prompt.replace("\\n", "\n"), "choices": choices,
            "answer": answer, "explanation": explanation,
        })
    if set(counts.values()) != {6 if bank == BANK else 4} or len({q["prompt"] for q in rows}) != len(rows):
        raise ValueError("Verify topic coverage and unique prompts")
    return rows


def seed(db):
    rows = questions() + questions(RESERVE)
    if len({q["prompt"] for q in rows}) != len(rows):
        raise ValueError("Repeated reassessment prompt")
    operations = [UpdateOne({"_id": q["_id"]}, {"$setOnInsert": q}, upsert=True) for q in rows]
    result = db.assessment_questions.bulk_write(operations)
    existing = {q["_id"]: q for q in db.assessment_questions.find({"bank": {"$in": [BANK, RESERVE]}})}
    if any(existing.get(q["_id"]) != q for q in rows):
        raise ValueError("Question version conflict. Publish a new bank version.")
    return result.upserted_count
