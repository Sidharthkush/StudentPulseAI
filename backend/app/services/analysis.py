import re
from decimal import Decimal

from app.models.question_bank import LEVELS, TOPICS
from app.services.academics import percentage

ALIASES = {
    "Java": {"java", "core java", "java programming", "programming in java",
             "object oriented programming in java", "oop in java", "advanced java"},
    "DSA": {"dsa", "data structures", "data structures and algorithms",
            "data structures algorithms", "algorithms"},
    "DBMS": {"dbms", "database management systems", "database management system",
             "databases", "database systems", "sql", "rdbms"},
}

EXERCISES = {
    "OOP": "Design a wallet class that rejects invalid deposits and protects its balance.",
    "Inheritance": "Trace constructor calls and field access in a parent and child class.",
    "Polymorphism": "Predict method calls through a parent reference, then compare an override with an overload.",
    "Exceptions": "Trace a parse failure through try, catch and finally blocks.",
    "Collections": "Insert duplicate values into a List, Set and Map and compare their contents.",
    "Arrays": "Trace an in-place array update and write the array after each iteration.",
    "Stacks": "Evaluate a postfix expression and draw the stack after each operation.",
    "Queues": "Trace a circular queue through insertions and removals across the array boundary.",
    "Searching": "Trace binary search on duplicate values and locate the first match.",
    "Sorting": "Show each pass of a sort and track the relative order of equal keys.",
    "SQL filtering": "Predict which rows survive a WHERE clause with NULL values and mixed AND/OR conditions.",
    "Joins": "Join customers to orders. Compare INNER and LEFT JOIN for a customer with no orders and one with two.",
    "Grouping": "Count orders per customer and compare filtering before and after grouping.",
    "Keys": "Choose keys for a student enrolment table and test a duplicate enrolment.",
    "Normalization": "Split an enrolment table into smaller relations and check that a join recovers the original rows.",
}


def marks_snapshot(records):
    totals = {subject: [Decimal(0), Decimal(0)] for subject in ALIASES}
    for row in records:
        if row["obtained"] is None:
            continue
        name = " ".join(re.findall(r"[a-z0-9]+", row["subject"].casefold()))
        for subject, aliases in ALIASES.items():
            if name in aliases:
                totals[subject][0] += Decimal(str(row["obtained"]))
                totals[subject][1] += Decimal(str(row["maximum"]))
    return {s: percentage(a, b) if b else None for s, (a, b) in totals.items()}


def finding(attempts, rules):
    count = len(attempts)
    hits = sum(a["correct"] for a in attempts)
    misses = sum(not a["correct"] and a["difficulty"] != LEVELS[2] for a in attempts)
    advanced = sum(a["correct"] and a["difficulty"] == LEVELS[2] for a in attempts)
    if count < rules["minimum"]:
        status = "Insufficient evidence"
    elif hits * 100 >= rules["strong"] * count and advanced and hits >= 2:
        status = "Strong"
    elif misses >= 2 and hits * 100 <= rules["practice"] * count:
        status = "Needs practice"
    else:
        status = "Developing"
    return {"status": status, "answered": count, "correct": hits,
            "accuracy": percentage(hits, count) if count else None,
            "coreMisses": misses, "advancedCorrect": advanced}


def analyse(session):
    attempts = session["attempts"]
    topics = []
    subjects = []
    for subject, mark in session["marks"].items():
        rows = [a for a in attempts if a["subject"] == subject]
        hits = sum(a["correct"] for a in rows)
        subjects.append({"subject": subject, "academic": mark, "answered": len(rows),
                         "correct": hits, "accuracy": percentage(hits, len(rows)) if rows else None})
        for topic, parent in TOPICS.items():
            if parent != subject:
                continue
            evidence = [a for a in rows if a["topic"] == topic]
            result = finding(evidence, session["rules"])
            if result["status"] in ("Needs practice", "Developing"):
                result["exercise"] = EXERCISES.get(topic)
            topics.append({"subject": subject, "topic": topic, **result})
    return {"subjects": subjects, "topics": topics,
            "practice": [t["topic"] for t in topics if t["status"] == "Needs practice"],
            "rules": session["rules"]}
