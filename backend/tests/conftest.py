import os
import tempfile

import pytest

if "TEST_DATABASE_URL" in os.environ:
    os.environ["DATABASE_URL"] = os.environ["TEST_DATABASE_URL"]
else:
    os.environ["DATABASE_URL"] = f"sqlite:///{tempfile.mkdtemp()}/test.db"
os.environ.update(AUTH_MODE="local", SECRET_KEY="t" * 40, ADMIN_EMAIL="admin@example.org", ADMIN_PASSWORD="a-long-password", FIRMS_MAP_KEY="", SUPABASE_URL="", STORAGE_DIR=tempfile.mkdtemp(), SOURCE_CHECK_MINUTES="600", ACCOUNTS_ENABLED="true", DOWNLOADS_ENABLED="true")


@pytest.fixture(scope="session")
def client():
    from fastapi.testclient import TestClient
    from app.main import app
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="session")
def admin(client):
    r = client.post("/api/v1/auth/login", json=dict(email="admin@example.org", password="a-long-password"))
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}
