import asyncio
from unittest.mock import AsyncMock, MagicMock
from pathlib import Path

from fastapi.testclient import TestClient
from backend.main import app
from backend.sync import Session, grade_url

def test_local_sync_and_origin(monkeypatch, tmp_path):
    monkeypatch.setattr("backend.sync.PROFILE", tmp_path / "profile")
    with TestClient(app, base_url="http://127.0.0.1:4173", client=("127.0.0.1", 5555)) as client:
        assert client.post("/sync").status_code == 403
        headers = {"x-unipilot": "sync"}
        assert client.post("/sync", headers={**headers, "origin": "https://example.org"}).status_code == 403
        assert client.post("/sync", headers=headers).status_code == 401
        assert app.state.bars.driver is None
        (tmp_path / "profile").mkdir()
        assert client.post("/sync", headers=headers).status_code == 401
        assert app.state.bars.driver is None
        app.state.bars.read = AsyncMock(return_value=[])
        response = client.post("/sync", headers=headers)
        assert response.json() == []
        assert response.headers["cache-control"] == "no-store"

def test_read_verified_grade_page():
    assert not grade_url("https://example.org/bars_web/ST_Study/Main/Main")
    session = Session()
    session.page = page = MagicMock()
    page.is_closed.return_value = False
    page.url = "https://bars.mpei.ru/bars_web/ST_Study/Main/Main"
    page.locator.return_value.count = AsyncMock(return_value=0)
    page.locator.return_value.first.wait_for = AsyncMock()
    page.content = AsyncMock(return_value=Path("frontend/tests/fixtures/автоматы.html").read_text())
    page.reload = AsyncMock()
    assert asyncio.run(session.read(False))[0].assessments[0].grade == 5
    asyncio.run(session.read(False))
    page.reload.assert_awaited_once()


def test_saved_grades_survive_new_server_and_failed_sync(monkeypatch, tmp_path):
    from parser.bars_parser import Subject

    monkeypatch.setattr("backend.sync.PROFILE", tmp_path / "profile")
    headers = {"X-UniPilot": "sync"}
    options = dict(base_url="http://127.0.0.1:4173", client=("127.0.0.1", 5555))
    with TestClient(app, **options) as client:
        assert client.get("/sync", headers=headers).json() is None
        app.state.bars.read = AsyncMock(return_value=[Subject("Математика", [])])
        assert client.post("/sync", headers=headers).status_code == 200
    with TestClient(app, **options) as client:
        assert client.post("/sync", headers=headers).status_code == 401
        saved = client.get("/sync", headers=headers)
        assert saved.headers["cache-control"] == "no-store"
        assert saved.json()["subjects"][0]["name"] == "Математика"
        assert saved.json()["updatedAt"]
        assert client.get("/sync").status_code == 403


def test_closes_bars_only_after_saving_grades(monkeypatch, tmp_path):
    from parser.bars_parser import Subject

    monkeypatch.setattr("backend.sync.PROFILE", tmp_path / "profile")
    headers = {"X-UniPilot": "sync"}
    with TestClient(app, base_url="http://127.0.0.1:4173", client=("127.0.0.1", 5555)) as client:
        session = app.state.bars
        session.read = AsyncMock(return_value=[Subject("Математика", [])])
        store = app.state.grades

        async def verify_saved():
            assert store.load()["subjects"][0]["name"] == "Математика"

        session.close = AsyncMock(side_effect=verify_saved)
        save = store.save
        store.save = MagicMock(side_effect=OSError)
        assert client.post("/sync", headers=headers).status_code == 502
        session.close.assert_not_awaited()
        store.save = save
        assert client.post("/sync", headers=headers).status_code == 200
        session.close.assert_awaited_once()


def test_saved_profile_uses_background_and_falls_back_to_login(monkeypatch, tmp_path):
    from fastapi import HTTPException

    monkeypatch.setattr("backend.sync.PROFILE", tmp_path)
    session = Session()
    session.open = AsyncMock()
    session.close = AsyncMock()
    session.read_page = AsyncMock(return_value=["ведомость"])
    assert asyncio.run(session.read(True)) == ["ведомость"]
    session.open.assert_awaited_once_with(headless=True)

    session.open.reset_mock()
    session.read_page.side_effect = [HTTPException(401), HTTPException(401)]
    try:
        asyncio.run(session.read(True))
    except HTTPException as error:
        assert error.status_code == 401
    assert [call.kwargs for call in session.open.await_args_list] == [
        {"headless": True}, {"headless": False},
    ]
