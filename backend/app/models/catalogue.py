from typing import get_args

from app.schemas.profile import CareerGoal

# Each subject maps skills to the topics they cover. Keep past versions stable.
VERSION = "1.0.0"
SUBJECTS = {
    "Java Developer": {
        "Java": {
            "Object-oriented design": ["OOP", "Inheritance", "Polymorphism"],
            "Error handling": ["Exceptions"],
            "Data structures": ["Collections"],
        },
        "DSA": {
            "Linear structures": ["Arrays", "Stacks", "Queues"],
            "Algorithms": ["Searching", "Sorting"],
        },
        "DBMS": {
            "SQL queries": ["SQL filtering", "Joins", "Grouping"],
            "Relational design": ["Keys", "Normalization"],
        },
    },
}
CATALOGUE = {
    "version": VERSION,
    "roles": {role: SUBJECTS.get(role) for role in get_args(CareerGoal)},
}
