from fastapi import APIRouter, Depends, Response

from app.services.firebase import verified_uid

router = APIRouter(prefix="/api/auth", tags=["authentication"])


@router.get("/me")
def current_user(response: Response, uid: str = Depends(verified_uid)) -> dict[str, str]:
    response.headers["Cache-Control"] = "no-store"
    return {"uid": uid}
