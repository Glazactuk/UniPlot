"""Личный локальный сеанс БАРС. Авторизацию выполняет студент в окне МЭИ."""
import asyncio
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from fastapi import APIRouter, HTTPException, Request, Response
from playwright.async_api import Error as PlaywrightError, async_playwright
from backend.grades_store import GradesStore
from parser.bars_parser import Subject, parse_html

PROFILE = Path(__file__).resolve().parents[1] / "data" / "bars-profile"
PORTAL = "https://bars.mpei.ru/bars_web/"
GRADE_PATH = "/bars_web/st_study/main/main"
LOGIN = "Завершите вход и двухфакторную проверку в окне БАРС."
HEADINGS = '[data-bs-toggle="collapse"][data-bs-target^="#s_ss_"]'


def official(url):
    parts = urlsplit(url)
    return parts.scheme == "https" and parts.netloc.lower() == "bars.mpei.ru"


def grade_url(url):
    return official(url) and urlsplit(url).path.lower().rstrip("/") == GRADE_PATH


class Session:
    def __init__(self):
        self.lock = asyncio.Lock()
        self.driver = self.context = self.page = None
        self.refresh = False

    async def close(self):
        try:
            if self.context:
                await self.context.close()
        finally:
            await self.stop_driver()

    async def stop_driver(self):
        try:
            if self.driver:
                await self.driver.stop()
        finally:
            self.driver = self.context = self.page = None
            self.refresh = False

    async def open(self, *, headless: bool):
        try:
            PROFILE.mkdir(parents=True, mode=0o700, exist_ok=True)
            PROFILE.chmod(0o700)
            self.driver = await async_playwright().start()
            self.context = await self.driver.chromium.launch_persistent_context(
                PROFILE, channel="chromium", headless=headless, accept_downloads=False,
            )
            self.page = self.context.pages[0] if self.context.pages else await self.context.new_page()
            self.page.set_default_timeout(12000)
            await self.page.goto(PORTAL, wait_until="domcontentloaded")
        except Exception:
            await self.close()
            raise HTTPException(503, "Не удалось открыть БАРС. Проверьте Chromium, графический рабочий стол и сеть.") from None

    async def read(self, connect):
        if self.page and not self.page.is_closed():
            return await self.read_page()
        await self.close()
        if not connect:
            raise HTTPException(401, "Чтобы обновить ведомость, нажмите «Подключить или обновить».")
        if PROFILE.is_dir():
            await self.open(headless=True)
            try:
                return await self.read_page()
            except HTTPException as error:
                if error.status_code != 401:
                    raise
            finally:
                await self.close()
        await self.open(headless=False)
        return await self.read_page()

    async def read_page(self):
        page = self.page
        if self.refresh and grade_url(page.url):
            await page.reload(wait_until="domcontentloaded")
        self.refresh = False
        if not official(page.url) or await page.locator('input[type=password]:visible').count():
            raise HTTPException(401, LOGIN)
        if not grade_url(page.url):
            links = page.get_by_role("link", name="Оценки БАРС", exact=True, include_hidden=True)
            targets = set()
            for link in await links.all():
                href = await link.get_attribute("href")
                if href and grade_url(target := urljoin(page.url, href)):
                    targets.add(target)
            if len(targets) != 1:
                raise HTTPException(401, "Завершите вход в окне БАРС и выберите свой кабинет или раздел «Оценки БАРС».")
            await page.goto(targets.pop(), wait_until="domcontentloaded")
        if not grade_url(page.url) or await page.locator('input[type=password]:visible').count():
            raise HTTPException(401, LOGIN)
        await page.locator(HEADINGS).first.wait_for(state="attached")
        rows = parse_html(await page.content())
        if not rows:
            raise HTTPException(422, "Ведомость не распознана.")
        self.refresh = True
        return rows


@asynccontextmanager
async def lifespan(app):
    app.state.bars = Session()
    app.state.grades = GradesStore(PROFILE.parent / "grades.sqlite3")
    try:
        yield
    finally:
        await app.state.bars.close()


router = APIRouter()


def require_local(request: Request):
    # Одна локальная сессия на процесс. Заголовок исключает запросы сторонних форм.
    local = {"127.0.0.1", "localhost"}
    origin = request.headers.get("origin")
    allowed = {f"http://{host}:{port}" for host in local for port in (4173, 5173, 8000)}
    if (str(request.base_url).rstrip("/") not in allowed
            or (origin is not None and origin not in allowed)
            or request.headers.get("x-unipilot") != "sync"
            or not request.client or request.client.host not in local | {"::1"}):
        raise HTTPException(403, "Требуется локальное подключение UniPilot.")


@router.get("/sync")
def saved_grades(request: Request, response: Response):
    require_local(request)
    response.headers["Cache-Control"] = "no-store"
    try:
        return request.app.state.grades.load()
    except Exception:
        raise HTTPException(500, "Не удалось прочитать сохранённую ведомость.") from None


@router.post("/sync", response_model_exclude_defaults=True)
async def sync(request: Request, response: Response) -> list[Subject]:
    require_local(request)
    response.headers["Cache-Control"] = "no-store"
    try:
        session = request.app.state.bars
        async with session.lock:
            subjects = await session.read(request.headers.get("x-bars-connect") == "1")
            if subjects:
                request.app.state.grades.save(subjects)
                try:
                    await session.close()
                except PlaywrightError:
                    # Chromium мог закрыться сам после сохранения ведомости.
                    pass
            return subjects
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(502, "Не удалось прочитать ведомость. Проверьте окно БАРС и повторите синхронизацию.") from None
