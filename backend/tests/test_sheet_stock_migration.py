"""Only disposable databases are migrated by these tests."""

import os
import sqlite3
import subprocess
import sys
from pathlib import Path


def test_sheet_stock_migration_preserves_legacy_values_and_images(tmp_path):
    database = tmp_path / "legacy.db"
    environment = {**os.environ, "DATABASE_URL": f"sqlite+aiosqlite:///{database}"}
    backend = Path(__file__).resolve().parents[1]

    def migrate(revision):
        subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", revision],
            cwd=backend,
            env=environment,
            capture_output=True,
            text=True,
            check=True,
        )

    migrate("020_add_wallpaper")
    with sqlite3.connect(database) as connection:
        connection.execute(
            "INSERT INTO user_sheet_projects "
            "(id,user_id,name,parts_data,sheet_width,sheet_height,kerf_width,"
            "material_type,sheet_thickness,allow_rotation,optimization_result,"
            "cutlist_image,cutlist_image_svg,created_at,updated_at) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                "a",
                "b",
                "Historical",
                "[]",
                1200.5,
                2500.25,
                2.125,
                "Custom",
                18.125,
                True,
                '{"original":true}',
                "legacy image",
                "original SVG",
                "2026-01-01",
                "2026-01-01",
            ),
        )
        before = connection.execute("SELECT * FROM user_sheet_projects").fetchone()
    migrate("head")
    with sqlite3.connect(database) as connection:
        cursor = connection.execute("SELECT * FROM user_sheet_projects")
        after = dict(
            zip(
                [column[0] for column in cursor.description],
                cursor.fetchone(),
                strict=True,
            )
        )
        assert after.pop("stock_options") is None
        assert tuple(after.values()) == before
        columns = {
            row[1]: row
            for row in connection.execute("PRAGMA table_info(user_sheet_projects)")
        }
        assert columns["sheet_width"][3] == columns["sheet_height"][3] == 0
