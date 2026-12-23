import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from firebase_admin import auth

from app.main import app
from app.services import firebase


class AuthTest(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.headers = {"Authorization": "Bearer invalid"}

    def test_uid_does_not_authenticate(self):
        for headers in [{}, {"Authorization": "Basic invalid"}]:
            response = self.client.get("/api/auth/me?uid=student", headers=headers)
            self.assertEqual(response.status_code, 401)

    def test_missing_configuration(self):
        with patch.object(firebase, "_app", None), patch.object(firebase.settings, "firebase_project_id", ""):
            self.assertEqual(self.client.get("/api/auth/me", headers=self.headers).status_code, 503)

    @patch.object(firebase, "admin_app")
    @patch.object(auth, "verify_id_token")
    def test_rejections(self, verify, admin):
        verify.side_effect = auth.InvalidIdTokenError("invalid")
        self.assertEqual(self.client.get("/api/auth/me", headers=self.headers).status_code, 401)
        verify.assert_called_once_with("invalid", app=admin.return_value, check_revoked=True)
        verify.side_effect = None
        verify.return_value = {"email_verified": False}
        self.assertEqual(self.client.get("/api/auth/me", headers=self.headers).status_code, 403)

    def test_local_preflight(self):
        response = self.client.options("/api/auth/me", headers={
            "Origin": "http://127.0.0.1:5173",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization",
        })
        self.assertEqual(response.status_code, 200)
