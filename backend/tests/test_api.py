"""Core API + security regression tests (pytest + FastAPI TestClient)."""
from __future__ import annotations

from datetime import UTC, datetime, timedelta


def test_health(client):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] in {"ok", "degraded"}
    assert body["database"]


def test_unauthenticated_blocked(client):
    assert client.get("/api/v1/assets").status_code == 401


def test_login_and_me(client, auth_headers):
    me = client.get("/api/v1/auth/me", headers=auth_headers)
    assert me.status_code == 200
    body = me.json()
    assert body["is_superuser"] is True
    assert len(body["permissions"]) > 20


def test_bad_login_rejected(client):
    from app.core.config import settings

    response = client.post(
        "/api/v1/auth/login",
        json={"email": settings.bootstrap_admin_email, "password": "definitely-wrong"},
    )
    assert response.status_code == 401


def test_asset_crud(client, auth_headers):
    created = client.post(
        "/api/v1/assets",
        headers=auth_headers,
        json={"name": "pytest-asset", "asset_type": "server", "criticality": "high"},
    )
    assert created.status_code == 201, created.text
    asset_id = created.json()["id"]

    fetched = client.get(f"/api/v1/assets/{asset_id}", headers=auth_headers)
    assert fetched.status_code == 200
    assert fetched.json()["name"] == "pytest-asset"

    listed = client.get("/api/v1/assets", headers=auth_headers, params={"q": "pytest-asset"})
    assert listed.status_code == 200 and listed.json()["total"] >= 1


def test_event_ingest_triggers_detection(client, auth_headers):
    now = datetime.now(UTC)
    events = [
        {
            "timestamp": (now - timedelta(minutes=i)).isoformat(),
            "source": "linux-auth",
            "event_type": "auth_failure",
            "severity": "low",
            "message": f"Failed password for root from 198.51.100.23 port {40000 + i}",
            "src_ip": "198.51.100.23",
            "host": "pytest-host",
            "outcome": "failure",
        }
        for i in range(6)
    ]
    ingest = client.post("/api/v1/events/ingest", headers=auth_headers, json={"events": events})
    assert ingest.status_code == 202, ingest.text
    assert ingest.json()["accepted"] == 6
    assert ingest.json()["alerts_created"] >= 1


def test_incident_lifecycle_and_evidence(client, auth_headers):
    created = client.post(
        "/api/v1/incidents",
        headers=auth_headers,
        json={"title": "pytest incident", "severity": "high", "priority": "P2", "category": "credential-access"},
    )
    assert created.status_code == 201, created.text
    incident_id = created.json()["id"]
    assert created.json()["reference"]

    patched = client.patch(f"/api/v1/incidents/{incident_id}", headers=auth_headers, json={"status": "investigating"})
    assert patched.status_code == 200 and patched.json()["status"] == "investigating"

    evidence = client.post(
        f"/api/v1/incidents/{incident_id}/evidence",
        headers=auth_headers,
        json={"name": "log excerpt", "kind": "log", "sha256": "a" * 64, "size_bytes": 10},
    )
    assert evidence.status_code == 201, evidence.text


def test_agent_task_produces_labeled_findings(client, auth_headers):
    roster = client.get("/api/v1/agents", headers=auth_headers)
    assert roster.status_code == 200 and len(roster.json()) == 10

    task = client.post(
        "/api/v1/agents/tasks",
        headers=auth_headers,
        json={"agent_key": "threat_detection", "input": {"events": []}},
    )
    assert task.status_code == 201, task.text
    body = task.json()
    assert body["status"] == "completed"
    assert all(f["kind"] in {"confirmed", "probable", "suspicious", "hypothesis"} for f in body["findings"])


def test_high_impact_action_requires_approval(client, auth_headers):
    asset = client.post("/api/v1/assets", headers=auth_headers, json={"name": "isolate-me", "criticality": "low"})
    asset_id = asset.json()["id"]

    resp = client.post(f"/api/v1/assets/{asset_id}/isolate", headers=auth_headers)
    assert resp.status_code == 202, resp.text
    approval_id = resp.json()["approval_id"]

    still_active = client.get(f"/api/v1/assets/{asset_id}", headers=auth_headers)
    assert still_active.json()["status"] == "active"

    decided = client.post(
        f"/api/v1/approvals/{approval_id}/decide",
        headers=auth_headers,
        json={"decision": "approved", "note": "confirmed"},
    )
    assert decided.status_code == 200

    isolated = client.get(f"/api/v1/assets/{asset_id}", headers=auth_headers)
    assert isolated.json()["status"] == "isolated"


def test_rbac_viewer_cannot_write(client, auth_headers):
    created = client.post(
        "/api/v1/users",
        headers=auth_headers,
        json={"email": "pytest-viewer@ai-soc.local", "full_name": "Viewer", "password": "Viewer-Pass-2026", "roles": ["viewer"]},
    )
    assert created.status_code == 201, created.text

    login = client.post("/api/v1/auth/login", json={"email": "pytest-viewer@ai-soc.local", "password": "Viewer-Pass-2026"})
    viewer = {"Authorization": f"Bearer {login.json()['access_token']}"}

    assert client.get("/api/v1/assets", headers=viewer).status_code == 200
    assert client.post("/api/v1/assets", headers=viewer, json={"name": "x", "criticality": "low"}).status_code == 403
    assert client.get("/api/v1/audit", headers=viewer).status_code == 403


def test_report_generation_pdf_and_csv(client, auth_headers):
    pdf = client.post("/api/v1/reports", headers=auth_headers, json={"kind": "soc_operations", "format": "pdf"})
    assert pdf.status_code == 201, pdf.text
    report_id = pdf.json()["id"]
    download = client.get(f"/api/v1/reports/{report_id}/download", headers=auth_headers)
    assert download.status_code == 200 and download.content[:4] == b"%PDF"

    csv = client.post("/api/v1/reports", headers=auth_headers, json={"kind": "asset", "format": "csv"})
    assert csv.status_code == 201


def test_dashboard_overview(client, auth_headers):
    response = client.get("/api/v1/dashboard/overview", headers=auth_headers)
    assert response.status_code == 200
    body = response.json()
    assert "stats" in body and len(body["events_timeline"]) == 24


def test_audit_trail_recorded(client, auth_headers):
    response = client.get("/api/v1/audit", headers=auth_headers)
    assert response.status_code == 200 and response.json()["total"] >= 1
