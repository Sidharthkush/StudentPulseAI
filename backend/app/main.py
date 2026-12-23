from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.auth import router as auth_router
from app.api.academics import router as academics_router
from app.api.assessments import router as assessment_router
from app.api.health import router
from app.api.profiles import router as profile_router
from app.api.roadmaps import router as roadmap_router
from app.api.practice import router as practice_router
from app.core.config import settings
from app.database.connection import lifespan

app = FastAPI(title="StudentPulse AI", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url, "http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST", "PUT", "DELETE", "PATCH"],
    allow_headers=["Authorization"],
)
app.include_router(router)
app.include_router(auth_router)
app.include_router(profile_router)
app.include_router(academics_router)
app.include_router(assessment_router)
app.include_router(roadmap_router)
app.include_router(practice_router)


@app.exception_handler(Exception)
async def unexpected_error(request: Request, exc: Exception):
    return JSONResponse({"detail": "Internal server error"}, status_code=500)
