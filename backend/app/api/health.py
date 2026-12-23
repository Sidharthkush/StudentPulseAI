from fastapi import APIRouter, Request, Response
from pymongo.errors import PyMongoError

from app.schemas.health import Health

router = APIRouter(prefix="/api/health")


@router.get("")
def health() -> Health:
    return Health(status="ok")


@router.get("/database")
def database_health(request: Request, response: Response) -> Health:
    try:
        request.app.state.db.command("ping")
    except PyMongoError:
        response.status_code = 503
        return Health(status="unavailable")
    return Health(status="connected")
