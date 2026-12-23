from pymongo import MongoClient

from app.core.config import settings
from app.models.question_bank import BANK, RESERVE, seed


if __name__ == "__main__":
    with MongoClient(settings.mongodb_uri.get_secret_value(), timeoutMS=8000) as client:
        db = client[settings.mongodb_db_name]
        inserted = seed(db)
        print(f"{inserted} inserted")
        for bank in (BANK, RESERVE):
            print(bank, db.assessment_questions.count_documents({"bank": bank}))
