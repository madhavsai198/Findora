import base64
import io

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app.config import get_settings
from app.main import app


def make_test_png_b64(bg=(20, 60, 150), patch=(210, 40, 40)) -> str:
    img = Image.new("RGB", (64, 64), color=bg)
    draw = ImageDraw.Draw(img)
    draw.rectangle([20, 20, 44, 44], fill=patch)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return base64.b64encode(buf.getvalue()).decode("ascii")


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def auth_headers():
    settings = get_settings()
    return {"X-Internal-Secret": settings.internal_api_secret}


def test_health_endpoint_does_not_leak_secrets(client):
    settings = get_settings()
    resp = client.get("/api/v1/health?probe=false")
    assert resp.status_code == 200
    body = resp.json()
    assert body["service"] == "findora-ai-service"
    assert body["aiProvider"] == "google-gemini"
    assert "geminiConfigured" in body
    assert "degradedMode" in body
    serialized = resp.text
    if settings.gemini_api_key:
        assert settings.gemini_api_key not in serialized
    assert settings.internal_api_secret not in serialized


def test_authentication_failures_on_protected_endpoints(client):
    payload = {
        "description": "Black Sony headphones left in reading room",
        "category": "ELECTRONICS",
        "reportType": "LOST",
    }

    missing_auth = client.post("/api/v1/analyze", json=payload)
    assert missing_auth.status_code == 401
    assert missing_auth.json()["detail"]["code"] == "MISSING_INTERNAL_SECRET"

    wrong_auth = client.post(
        "/api/v1/analyze",
        headers={"X-Internal-Secret": "wrong-secret"},
        json=payload,
    )
    assert wrong_auth.status_code == 403
    assert wrong_auth.json()["detail"]["code"] == "INVALID_INTERNAL_SECRET"

    missing_match_auth = client.post(
        "/api/v1/match",
        json={
            "targetReport": {
                "id": "t1",
                "reportType": "LOST",
                "category": "BAG",
                "description": "Navy backpack",
            },
            "candidates": [
                {
                    "id": "c1",
                    "reportType": "FOUND",
                    "category": "BAG",
                    "description": "Navy backpack",
                }
            ],
        },
    )
    assert missing_match_auth.status_code == 401


def test_invalid_inputs_rejected(client, auth_headers):
    # Description too short
    short_desc = client.post(
        "/api/v1/analyze",
        headers=auth_headers,
        json={"description": "abc", "category": "BAG", "reportType": "LOST"},
    )
    assert short_desc.status_code == 422

    # Invalid category
    bad_cat = client.post(
        "/api/v1/analyze",
        headers=auth_headers,
        json={
            "description": "Valid description over five chars",
            "category": "SPACESHIP",
            "reportType": "LOST",
        },
    )
    assert bad_cat.status_code == 422

    # Corrupted base64 image
    bad_image = client.post(
        "/api/v1/analyze",
        headers=auth_headers,
        json={
            "description": "Black wallet lost near main gate",
            "category": "WALLET_ID",
            "reportType": "LOST",
            "imageBase64": base64.b64encode(b"not-a-valid-png").decode("ascii"),
        },
    )
    assert bad_image.status_code == 400
    assert bad_image.json()["detail"]["code"] == "INVALID_ANALYSIS_INPUT"

    # SSRF internal URL guard
    blocked_url = client.post(
        "/api/v1/analyze",
        headers=auth_headers,
        json={
            "description": "Black wallet lost near main gate",
            "category": "WALLET_ID",
            "reportType": "LOST",
            "imageUrl": "http://127.0.0.1:5000/secret.png",
        },
    )
    assert blocked_url.status_code == 400


def test_text_only_analysis_and_no_invented_attributes(client, auth_headers, monkeypatch):
    # Force empty Gemini key to verify deterministic text-only behavior without inventing unseen traits
    monkeypatch.setenv("GEMINI_API_KEY", "")
    get_settings.cache_clear()
    try:
        resp = client.post(
            "/api/v1/analyze",
            headers=auth_headers,
            json={
                "description": "Plain pouch left on classroom desk with small zipper scratch",
                "category": "BAG",
                "reportType": "FOUND",
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["imagesProcessed"] == 0
        assert body["brand"] is None
        assert body["mainColor"] is None
        assert body["degradedMode"] is True
        assert body["analysisStatus"] == "DEGRADED"
        assert body["provider"] == "local-heuristic-fallback"
    finally:
        monkeypatch.delenv("GEMINI_API_KEY", raising=False)
        get_settings.cache_clear()


def test_valid_image_analysis_and_gemini_unavailable_fallback(client, auth_headers, monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "secret-key-should-not-leak-999999")
    get_settings.cache_clear()

    async def fake_gemini_error(*args, **kwargs):
        from app.providers.gemini_provider import GeminiUnavailableError

        raise GeminiUnavailableError("Simulated network outage for secret-key-should-not-leak-999999")

    monkeypatch.setattr("app.agents.intake_vision_agent.analyze_with_gemini", fake_gemini_error)
    try:
        resp = client.post(
            "/api/v1/analyze",
            headers=auth_headers,
            json={
                "description": "Blue Sony backpack with red square patch",
                "category": "BAG",
                "reportType": "LOST",
                "title": "Blue Sony Backpack",
                "imageBase64": make_test_png_b64(),
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["imagesProcessed"] == 1
        assert body["brand"] == "Sony"
        assert body["mainColor"] == "Blue"
        assert body["degradedMode"] is True
        assert body["analysisStatus"] == "DEGRADED"
        assert "GEMINI" in body["degradedReason"].upper() or "OUTAGE" in body["degradedReason"].upper()
    finally:
        monkeypatch.delenv("GEMINI_API_KEY", raising=False)
        get_settings.cache_clear()


def test_matching_lost_and_found_reports_and_verification_guard(client, auth_headers, monkeypatch):
    # Test local multi-signal ranking deterministically when Gemini key is absent
    monkeypatch.setenv("GEMINI_API_KEY", "")
    get_settings.cache_clear()
    try:
        img_blue = make_test_png_b64(bg=(20, 60, 150), patch=(210, 40, 40))
        img_green = make_test_png_b64(bg=(20, 160, 50), patch=(240, 240, 20))

        resp = client.post(
            "/api/v1/match",
            headers=auth_headers,
            json={
                "targetReport": {
                    "id": "lost-101",
                    "reportType": "LOST",
                    "category": "BAG",
                    "title": "Blue Sony Backpack",
                    "description": "Navy blue Sony backpack with red square patch and broken zipper pull",
                    "brand": "Sony",
                    "primaryColor": "Blue",
                    "distinctiveFeatures": "Red square patch, broken zipper pull",
                    "locationLabel": "NIAT Academic Block Room 204",
                    "eventId": "evt-1",
                    "imageBase64": img_blue,
                },
                "candidates": [
                    {
                        "id": "found-wrong-keys",
                        "reportType": "FOUND",
                        "category": "KEYS",
                        "title": "Silver Keys",
                        "description": "Set of silver keys found near parking lot",
                        "primaryColor": "Silver",
                        "locationLabel": "Parking Gate",
                    },
                    {
                        "id": "found-green-bag",
                        "reportType": "FOUND",
                        "category": "BAG",
                        "title": "Green Wildcraft Bag",
                        "description": "Green Wildcraft school backpack found in canteen",
                        "brand": "Wildcraft",
                        "primaryColor": "Green",
                        "locationLabel": "Canteen",
                        "imageBase64": img_green,
                    },
                    {
                        "id": "found-best-match",
                        "reportType": "FOUND",
                        "category": "BAG",
                        "title": "Blue Sony Backpack",
                        "description": "Blue Sony backpack found in NIAT Academic Block with red square patch",
                        "brand": "Sony",
                        "primaryColor": "Blue",
                        "distinctiveFeatures": "Red square patch",
                        "locationLabel": "NIAT Academic Block Hallway",
                        "eventId": "evt-1",
                        "imageBase64": img_blue,
                    },
                ],
                "minScore": 0.2,
            },
        )
        assert resp.status_code == 200
        body = resp.json()
        assert body["degradedMode"] is True
        assert body["totalCandidatesEvaluated"] == 3
        assert len(body["matches"]) >= 2

        top = body["matches"][0]
        assert top["candidateId"] == "found-best-match"
        assert top["claimStatus"] == "POTENTIAL_MATCH_REQUIRES_VERIFICATION"
        assert top["requiresHumanVerification"] is True
        assert top["signalBreakdown"]["imageScore"] is not None
        assert top["signalBreakdown"]["imageScore"] > 0.9
        assert top["overallScore"] > body["matches"][1]["overallScore"]
    finally:
        monkeypatch.delenv("GEMINI_API_KEY", raising=False)
        get_settings.cache_clear()


def test_live_gemini_vision_and_matching_integration(client, auth_headers):
    """Real non-mocked Google Gemini integration check when GEMINI_API_KEY is configured."""
    settings = get_settings()
    if not settings.gemini_api_key:
        pytest.skip("GEMINI_API_KEY not configured")

    health = client.get("/api/v1/health")
    assert health.status_code == 200
    health_data = health.json()
    assert health_data["geminiConfigured"] is True
    assert health_data["aiProviderStatus"] == "ready"
    assert health_data["degradedMode"] is False

    img_b64 = make_test_png_b64(bg=(25, 65, 145), patch=(200, 35, 35))
    analyze_resp = client.post(
        "/api/v1/analyze",
        headers=auth_headers,
        json={
            "description": "Blue Sony backpack with a red patch in the center",
            "category": "BAG",
            "reportType": "LOST",
            "title": "Blue Backpack",
            "imageBase64": img_b64,
        },
    )
    assert analyze_resp.status_code == 200
    a_body = analyze_resp.json()
    assert a_body["degradedMode"] is False
    assert a_body["analysisStatus"] == "COMPLETED"
    assert a_body["provider"] == "google-gemini"
    assert a_body["imagesProcessed"] == 1

    match_resp = client.post(
        "/api/v1/match",
        headers=auth_headers,
        json={
            "targetReport": {
                "id": "live-lost-1",
                "reportType": "LOST",
                "category": "BAG",
                "title": "Blue Sony Backpack",
                "description": "Blue Sony backpack with red center patch",
                "brand": "Sony",
                "primaryColor": "Blue",
                "distinctiveFeatures": "Red patch in center",
                "locationLabel": "NIAT Main Block",
                "imageBase64": img_b64,
            },
            "candidates": [
                {
                    "id": "live-found-1",
                    "reportType": "FOUND",
                    "category": "BAG",
                    "title": "Blue Sony Backpack",
                    "description": "Blue Sony backpack found in NIAT Main Block with red square patch",
                    "brand": "Sony",
                    "primaryColor": "Blue",
                    "distinctiveFeatures": "Red square patch",
                    "locationLabel": "NIAT Main Block Reception",
                    "imageBase64": img_b64,
                }
            ],
        },
    )
    assert match_resp.status_code == 200
    m_body = match_resp.json()
    assert m_body["degradedMode"] is False
    assert m_body["provider"] == "google-gemini"
    assert len(m_body["matches"]) == 1
    assert m_body["matches"][0]["claimStatus"] == "POTENTIAL_MATCH_REQUIRES_VERIFICATION"
    assert m_body["matches"][0]["requiresHumanVerification"] is True
