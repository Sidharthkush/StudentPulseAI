from threading import Lock

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from firebase_admin import App, auth, credentials, initialize_app
from firebase_admin.exceptions import FirebaseError
from google.auth.exceptions import GoogleAuthError
from requests.exceptions import RequestException

from app.core.config import settings

_lock = Lock()
_app: App | None = None
bearer = HTTPBearer(auto_error=False)


def admin_app() -> App:
    global _app
    with _lock:
        if _app is None:
            project = settings.firebase_project_id.strip()
            path = settings.google_application_credentials.strip()
            if not project or not path:
                raise HTTPException(503, "Firebase Admin is not configured.")
            try:
                credential = credentials.Certificate(path)
                if credential.project_id != project:
                    raise ValueError("Project mismatch")
                _app = initialize_app(credential, {"projectId": project}, name="studentpulse")
            except (OSError, ValueError, TypeError, AttributeError, GoogleAuthError):
                raise HTTPException(503, "Check Firebase Admin configuration.") from None
        return _app


def verified_uid(token: HTTPAuthorizationCredentials | None = Depends(bearer)) -> str:
    unauthorized = HTTPException(401, "Sign in again.", headers={"WWW-Authenticate": "Bearer"})
    if not token:
        raise unauthorized
    app = admin_app()
    try:
        claims = auth.verify_id_token(token.credentials, app=app, check_revoked=True)
    except (auth.CertificateFetchError, GoogleAuthError, RequestException):
        raise HTTPException(503, "Token verification unavailable.") from None
    except (ValueError, auth.InvalidIdTokenError, auth.UserDisabledError, auth.UserNotFoundError):
        raise unauthorized from None
    except FirebaseError:
        raise HTTPException(503, "Authentication unavailable.") from None
    if claims.get("email_verified") is not True:
        raise HTTPException(403, "Verify your email first.")
    return claims["uid"]
