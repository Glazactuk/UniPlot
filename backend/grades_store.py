"""Последняя успешно синхронизированная ведомость на этом компьютере."""
import json
import os
import sqlite3
from contextlib import closing
from dataclasses import asdict
from datetime import datetime, timezone
from pathlib import Path

from parser.bars_parser import Subject


class GradesStore:
    def __init__(self, path: Path):
        self.path = path

    def load(self):
        if not self.path.is_file():
            return None
        with closing(sqlite3.connect(self.path)) as db:
            row = db.execute("SELECT payload, updated_at FROM snapshot WHERE id = 1").fetchone()
        return {"subjects": json.loads(row[0]), "updatedAt": row[1]} if row else None

    def save(self, subjects: list[Subject]):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        os.close(os.open(self.path, os.O_CREAT | os.O_RDWR, 0o600))
        self.path.chmod(0o600)
        payload = json.dumps([asdict(subject) for subject in subjects], ensure_ascii=False, default=str)
        updated_at = datetime.now(timezone.utc).isoformat()
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("CREATE TABLE IF NOT EXISTS snapshot (id INTEGER PRIMARY KEY, payload TEXT NOT NULL, updated_at TEXT NOT NULL)")
            db.execute("INSERT OR REPLACE INTO snapshot VALUES (1, ?, ?)", (payload, updated_at))
