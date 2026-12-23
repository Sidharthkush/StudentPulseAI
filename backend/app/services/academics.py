from decimal import Decimal, ROUND_HALF_UP
from unicodedata import normalize

from app.schemas.academic import AcademicInput, AcademicRecord, Overview


def ensure_academic_index(collection):
    collection.create_index([("uid", 1), ("semester", 1), ("subjectKey", 1)], unique=True)


def document(fields: AcademicInput):
    key = normalize("NFKC", fields.subject).casefold()
    return {**fields.model_dump(), "subjectKey": key}


def percentage(obtained, maximum):
    if obtained is None:
        return None
    ratio = Decimal(str(obtained)) * 100 / Decimal(str(maximum))
    return float(ratio.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def present(doc):
    return AcademicRecord(
        id=str(doc["_id"]), subject=doc["subject"], semester=doc["semester"],
        obtained=doc["obtained"], maximum=doc["maximum"],
        percentage=percentage(doc["obtained"], doc["maximum"]),
    )


def overview(collection, uid: str):
    rows = collection.find({"uid": uid}).sort([("semester", -1), ("subjectKey", 1)])
    records = [present(doc) for doc in rows]
    marked = [row for row in records if row.obtained is not None]
    overall = None
    if marked:
        overall = percentage(
            sum(Decimal(str(row.obtained)) for row in marked),
            sum(Decimal(str(row.maximum)) for row in marked),
        )
    return Overview(records=records, overall=overall)
