import unittest
from unittest.mock import Mock

from fastapi.testclient import TestClient
from pymongo.errors import ConnectionFailure

from app.main import app


class HealthTest(unittest.TestCase):
    def test_health(self):
        with TestClient(app) as client:
            self.assertEqual(client.get("/api/health").json(), {"status": "ok"})
            db = app.state.db = Mock()
            self.assertEqual(client.get("/api/health/database").json(), {"status": "connected"})
            db.command.assert_called_once_with("ping")
            db.command.side_effect = ConnectionFailure()
            self.assertEqual(client.get("/api/health/database").status_code, 503)
