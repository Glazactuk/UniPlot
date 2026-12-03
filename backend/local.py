"""Запуск готового UniPilot и API одним локальным процессом."""

from pathlib import Path

from starlette.staticfiles import StaticFiles
from starlette.types import Scope
import uvicorn

from backend.main import app


class DashboardFiles(StaticFiles):
    async def get_response(self, path: str, scope: Scope):
        if path.strip("/") in {"subjects", "automats", "deadlines", "import"}:
            path = "index.html"
        return await super().get_response(path, scope)


def main() -> None:
    dist = Path(__file__).resolve().parents[1] / "frontend" / "dist"
    if not (dist / "index.html").is_file():
        raise SystemExit("Сначала выполните pnpm build в каталоге frontend.")
    app.mount("/", DashboardFiles(directory=dist, html=True), name="интерфейс")
    uvicorn.run(app, host="127.0.0.1", port=4173, access_log=False)


if __name__ == "__main__":
    main()
