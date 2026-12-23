from contextlib import asynccontextmanager

from fastapi import FastAPI
from pymongo import MongoClient
from pymongo.errors import PyMongoError
from starlette.concurrency import run_in_threadpool

from app.core.config import settings
from app.services.profiles import ensure_index
from app.services.academics import ensure_academic_index


@asynccontextmanager
async def lifespan(app: FastAPI):
    with MongoClient(settings.mongodb_uri.get_secret_value(), timeoutMS=3000,
                     serverSelectionTimeoutMS=3000, connect=False, tz_aware=True) as client:
        app.state.db = client[settings.mongodb_db_name]
        app.state.academic_index_ready = False
        try:
            await run_in_threadpool(ensure_index, app.state.db.student_profiles)
            app.state.profile_index_ready = True
        except PyMongoError:
            # Preserve health endpoints during outages and retry before profile access.
            app.state.profile_index_ready = False
        if app.state.profile_index_ready:
            try:
                await run_in_threadpool(ensure_academic_index, app.state.db.academic_records)
                app.state.academic_index_ready = True
            except PyMongoError:
                pass  # Retry on first authenticated request.
        yield
