import asyncio
from httpx import ASGITransport, AsyncClient
from app import app


def get(path: str):
    async def request():
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            return await client.get(path)

    return asyncio.run(request())


def test_health():
    response = get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "service": "propertysphere-analytics"}


def test_ready():
    assert get("/ready").json()["status"] == "ready"


def test_unknown_route():
    assert get("/not-implemented").status_code == 404
