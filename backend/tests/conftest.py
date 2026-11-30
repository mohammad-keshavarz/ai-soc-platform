"""Pytest configuration: isolated, throwaway test database + app import path.

No real secrets are used; a temporary SQLite file inside the project is created
and removed. Tests never touch any production or user database.
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
PROJECT_ROOT = BACKEND_ROOT.parent
TMP_DB = PROJECT_ROOT / "data" / "_pytest_tmp.db"

# Set environment BEFORE importing application modules.
os.environ["ENVIRONMENT"] = "test"
os.environ["SECRET_KEY"] = "pytest-not-a-real-secret-key-0123456789abcdef"
os.environ["DATABASE_URL"] = f"sqlite:///{TMP_DB}"
os.environ["BOOTSTRAP_ADMIN_EMAIL"] = "admin@ai-soc.local"
os.environ["BOOTSTRAP_ADMIN_PASSWORD"] = "Pytest-Admin-2026"
os.environ["AI_PROVIDER"] = "rules"
os.environ["ENABLE_DEMO_DATA"] = "false"
os.environ["RATE_LIMIT_PER_MINUTE"] = "100000"
os.environ["LOGIN_RATE_LIMIT_PER_MINUTE"] = "100000"

sys.path.insert(0, str(BACKEND_ROOT))

# Fresh DB for the session.
for suffix in ("", "-wal", "-shm"):
    candidate = Path(str(TMP_DB) + suffix)
    if candidate.exists():
        candidate.unlink()

TMP_DB.parent.mkdir(parents=True, exist_ok=True)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="session")
def auth_headers(client):
    response = client.post(
        "/api/v1/auth/login",
        json={
            "email": settings.bootstrap_admin_email,
            "password": settings.bootstrap_admin_password,
        },
    )
    assert response.status_code == 200, response.text
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
