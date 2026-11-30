"""End-to-end API smoke test against the running application (TestClient)."""
from __future__ import annotations

import os
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.main import app  # noqa: E402

PASS = 0
FAIL = 0


def check(label: str, condition: bool, detail: str = "") -> None:
    global PASS, FAIL
    if condition:
        PASS += 1
        print(f"  PASS  {label}")
    else:
        FAIL += 1
        print(f"  FAIL  {label} {detail}")


def main() -> int:
    with TestClient(app) as client:
        print("== health ==")
        r = client.get("/api/v1/health")
        check("health 200", r.status_code == 200, r.text[:200])
        check("database ok", r.json().get("status") in {"ok", "degraded"}, r.text[:200])

        print("== auth ==")
        r = client.post(
            "/api/v1/auth/login",
            json={"email": settings.bootstrap_admin_email, "password": settings.bootstrap_admin_password},
        )
        check("login 200", r.status_code == 200, r.text[:300])
        if r.status_code != 200:
            return 1
        tokens = r.json()
        headers = {"Authorization": f"Bearer {tokens['access_token']}"}

        r = client.get("/api/v1/auth/me", headers=headers)
        check("me 200", r.status_code == 200, r.text[:200])
        check("admin has permissions", len(r.json().get("permissions", [])) > 20)

        r = client.post("/api/v1/auth/login", json={"email": settings.bootstrap_admin_email, "password": "wrong"})
        check("bad login rejected", r.status_code == 401, str(r.status_code))

        r = client.get("/api/v1/assets")
        check("unauthenticated blocked", r.status_code == 401, str(r.status_code))

        print("== assets ==")
        r = client.post(
            "/api/v1/assets",
            headers=headers,
            json={
                "name": "web-prod-01",
                "hostname": "web-prod-01.corp.local",
                "ip_address": "10.20.30.11",
                "asset_type": "server",
                "criticality": "critical",
                "exposure": "external",
                "os": "Ubuntu 26.04",
                "tags": ["production", "web"],
            },
        )
        check("create asset 201", r.status_code == 201, r.text[:300])
        asset_id = r.json()["id"] if r.status_code == 201 else None

        r = client.get("/api/v1/assets", headers=headers, params={"q": "web-prod"})
        check("search assets", r.status_code == 200 and r.json()["total"] >= 1, r.text[:200])

        r = client.get(f"/api/v1/assets/{asset_id}/history", headers=headers)
        check("asset history", r.status_code == 200 and len(r.json()) >= 1)

        print("== telemetry + detection ==")
        now = datetime.now(UTC)
        events = [
            {
                "timestamp": (now - timedelta(minutes=i)).isoformat(),
                "source": "linux-auth",
                "event_type": "auth_failure",
                "severity": "low",
                "message": f"Failed password for root from 198.51.100.23 port {40000 + i}",
                "src_ip": "198.51.100.23",
                "host": "web-prod-01.corp.local",
                "outcome": "failure",
                "asset_id": asset_id,
            }
            for i in range(6)
        ]
        r = client.post("/api/v1/events/ingest", headers=headers, json={"events": events})
        check("batch ingest 202", r.status_code == 202, r.text[:300])
        if r.status_code == 202:
            check("detection fired", r.json()["alerts_created"] >= 1, r.text)

        r = client.get("/api/v1/alerts", headers=headers)
        check("alerts listed", r.status_code == 200 and r.json()["total"] >= 1, r.text[:200])
        alert_id = r.json()["items"][0]["id"] if r.json()["total"] else None

        r = client.get(f"/api/v1/alerts/{alert_id}/events", headers=headers)
        check("alert events", r.status_code == 200 and len(r.json()) >= 1)

        print("== hunting ==")
        r = client.post(
            "/api/v1/detections/hunts",
            headers=headers,
            json={"query": "event_type:auth_failure src_ip:198.51.100.23", "limit": 50},
        )
        check("hunt query", r.status_code == 200 and r.json()["matched"] >= 6, r.text[:300])

        print("== incidents ==")
        r = client.post(
            "/api/v1/incidents",
            headers=headers,
            json={
                "title": "Credential brute force against web-prod-01",
                "severity": "high",
                "priority": "P2",
                "category": "credential-access",
                "asset_id": asset_id,
                "alert_ids": [alert_id] if alert_id else [],
                "mitre_tactics": ["Credential Access"],
            },
        )
        check("create incident 201", r.status_code == 201, r.text[:300])
        incident_id = r.json()["id"] if r.status_code == 201 else None
        reference = r.json()["reference"] if r.status_code == 201 else ""

        r = client.post(
            f"/api/v1/incidents/{incident_id}/timeline",
            headers=headers,
            json={"message": "Analyst confirmed the source IP is external.", "kind": "note"},
        )
        check("timeline entry", r.status_code == 201, r.text[:200])

        r = client.patch(
            f"/api/v1/incidents/{incident_id}", headers=headers, json={"status": "investigating"}
        )
        check("incident status update", r.status_code == 200 and r.json()["status"] == "investigating")

        r = client.post(
            f"/api/v1/incidents/{incident_id}/evidence",
            headers=headers,
            json={"name": "auth.log excerpt", "kind": "log", "sha256": "a" * 64, "size_bytes": 2048},
        )
        check("evidence added", r.status_code == 201, r.text[:200])

        print("== approvals ==")
        r = client.post(f"/api/v1/assets/{asset_id}/isolate", headers=headers)
        check("isolation needs approval", r.status_code == 202, r.text[:200])
        approval_id = r.json().get("approval_id") if r.status_code == 202 else None

        r = client.get(f"/api/v1/assets/{asset_id}", headers=headers)
        check("asset not isolated yet", r.json()["status"] == "active")

        r = client.post(
            f"/api/v1/approvals/{approval_id}/decide",
            headers=headers,
            json={"decision": "approved", "note": "Confirmed compromise."},
        )
        check("approval decided", r.status_code == 200, r.text[:200])

        r = client.get(f"/api/v1/assets/{asset_id}", headers=headers)
        check("asset isolated after approval", r.json()["status"] == "isolated", r.text[:200])

        print("== agents ==")
        r = client.get("/api/v1/agents", headers=headers)
        check("agent roster", r.status_code == 200 and len(r.json()) == 10, r.text[:200])

        r = client.post(
            "/api/v1/agents/tasks",
            headers=headers,
            json={"agent_key": "incident_response", "input": {"incident_id": incident_id}},
        )
        check("agent task", r.status_code == 201, r.text[:400])
        if r.status_code == 201:
            body = r.json()
            check("agent completed", body["status"] == "completed", body.get("error") or "")
            check("agent produced findings", len(body["findings"]) > 0)
            check("agent labels findings", all(f["kind"] in {"confirmed", "probable", "suspicious", "hypothesis"} for f in body["findings"]))

        print("== playbooks ==")
        r = client.get("/api/v1/playbooks", headers=headers)
        check("playbooks seeded", r.status_code == 200 and r.json()["total"] >= 3, r.text[:200])
        playbook_id = next((p["id"] for p in r.json()["items"] if "Ransomware" in p["name"]), None)

        r = client.post(
            f"/api/v1/playbooks/{playbook_id}/run",
            headers=headers,
            json={"context": {"incident_id": incident_id, "asset_id": asset_id}},
        )
        check("playbook run starts", r.status_code == 202, r.text[:300])
        check("playbook pauses for approval", r.json()["status"] == "awaiting_approval", r.json().get("status", ""))

        print("== reports ==")
        r = client.post(
            "/api/v1/reports",
            headers=headers,
            json={"kind": "soc_operations", "format": "pdf"},
        )
        check("pdf report generated", r.status_code == 201, r.text[:300])
        report_id = r.json()["id"] if r.status_code == 201 else None
        if report_id:
            r = client.get(f"/api/v1/reports/{report_id}/download", headers=headers)
            check("pdf downloadable", r.status_code == 200 and r.content[:4] == b"%PDF", str(r.status_code))

        r = client.post("/api/v1/reports", headers=headers, json={"kind": "asset", "format": "csv"})
        check("csv report generated", r.status_code == 201, r.text[:200])

        print("== dashboard ==")
        r = client.get("/api/v1/dashboard/overview", headers=headers)
        check("overview 200", r.status_code == 200, r.text[:300])
        if r.status_code == 200:
            body = r.json()
            check("stats reflect data", body["stats"]["assets_total"] >= 1)
            check("timeline present", len(body["events_timeline"]) == 24)

        print("== search ==")
        r = client.get("/api/v1/search", headers=headers, params={"q": "web-prod"})
        check("global search", r.status_code == 200 and r.json()["total"] >= 1, r.text[:200])

        print("== audit ==")
        r = client.get("/api/v1/audit", headers=headers)
        check("audit trail", r.status_code == 200 and r.json()["total"] >= 5, r.text[:200])

        print("== rbac ==")
        r = client.post(
            "/api/v1/users",
            headers=headers,
            json={
                "email": "viewer@ai-soc.local",
                "full_name": "Read Only",
                "password": "Viewer-Pass-2026",
                "roles": ["viewer"],
            },
        )
        check("create viewer", r.status_code == 201, r.text[:300])
        r = client.post(
            "/api/v1/auth/login",
            json={"email": "viewer@ai-soc.local", "password": "Viewer-Pass-2026"},
        )
        viewer_headers = {"Authorization": f"Bearer {r.json()['access_token']}"}
        r = client.get("/api/v1/assets", headers=viewer_headers)
        check("viewer can read assets", r.status_code == 200)
        r = client.post(
            "/api/v1/assets", headers=viewer_headers,
            json={"name": "forbidden", "criticality": "low"},
        )
        check("viewer cannot write assets", r.status_code == 403, str(r.status_code))
        r = client.get("/api/v1/audit", headers=viewer_headers)
        check("viewer cannot read audit", r.status_code == 403, str(r.status_code))

    print()
    print(f"RESULT: {PASS} passed, {FAIL} failed")
    return 0 if FAIL == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
