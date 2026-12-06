import argparse
import os
import sqlite3
import sys
from pathlib import Path
from urllib.parse import quote


IGNORED_LEGACY_TABLES = {
    "cache",
    "cache_locks",
    "failed_jobs",
    "django_content_type",
    "django_migrations",
    "job_batches",
    "jobs",
    "migrations",
    "password_reset_tokens",
    "sessions",
}


def quote_identifier(value):
    return '"' + value.replace('"', '""') + '"'


def open_read_only(path):
    uri_path = quote(str(path).replace("\\", "/"), safe="/:")
    return sqlite3.connect(f"file:{uri_path}?mode=ro", uri=True)


def main():
    parser = argparse.ArgumentParser(
        description="Back up a Laravel SQLite database and import mapped rows into a new Django database."
    )
    parser.add_argument("--source", required=True, type=Path)
    parser.add_argument("--backup", required=True, type=Path)
    parser.add_argument("--destination", required=True, type=Path)
    args = parser.parse_args()

    source = args.source.resolve(strict=True)
    backup = args.backup.resolve()
    destination = args.destination.resolve()
    if source == backup or source == destination or backup == destination:
        parser.error("Source, backup, and destination must be three different files.")
    if backup.exists():
        parser.error(f"Backup already exists; choose a new backup path: {backup}")
    if destination.exists():
        parser.error(f"Destination already exists; choose a new database path: {destination}")
    if source.suffix.lower() not in {".sqlite", ".sqlite3", ".db"}:
        parser.error("Source must be a SQLite database file.")

    backup.parent.mkdir(parents=True, exist_ok=True)
    destination.parent.mkdir(parents=True, exist_ok=True)
    source_connection = open_read_only(source)
    try:
        with sqlite3.connect(backup) as backup_connection:
            source_connection.backup(backup_connection)
    finally:
        source_connection.close()

    with sqlite3.connect(backup) as backup_connection:
        integrity = backup_connection.execute("PRAGMA integrity_check").fetchone()[0]
        if integrity != "ok":
            raise RuntimeError(f"SQLite backup integrity check failed: {integrity}")

    os.environ["DJANGO_SETTINGS_MODULE"] = "agroinsight.settings"
    os.environ["AGRO_DJANGO_DB"] = str(destination)
    os.environ.setdefault("DJANGO_DEBUG", "true")
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    import django

    django.setup()
    from django.apps import apps
    from django.core.management import call_command

    call_command("migrate", interactive=False, verbosity=0)

    source_connection = sqlite3.connect(backup)
    target_connection = sqlite3.connect(destination)
    try:
        source_tables = {
            row[0]
            for row in source_connection.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
            )
        }
        target_tables = {model._meta.db_table for model in apps.get_app_config("agroapi").get_models()}
        unknown_tables = source_tables - target_tables - IGNORED_LEGACY_TABLES
        if unknown_tables:
            raise RuntimeError(
                "Unmapped application tables prevent a complete data migration: "
                + ", ".join(sorted(unknown_tables))
            )

        source_connection.row_factory = sqlite3.Row
        target_connection.execute("PRAGMA foreign_keys=OFF")
        target_connection.execute("BEGIN")
        counts = {}
        for table in sorted(source_tables & target_tables):
            source_info = source_connection.execute(
                f"PRAGMA table_info({quote_identifier(table)})"
            ).fetchall()
            target_info = target_connection.execute(
                f"PRAGMA table_info({quote_identifier(table)})"
            ).fetchall()
            source_columns = {row["name"] for row in source_info}
            target_columns = {row[1] for row in target_info}
            unmapped_columns = source_columns - target_columns
            if unmapped_columns:
                raise RuntimeError(
                    f"Unmapped columns in {table} prevent a complete data migration: "
                    + ", ".join(sorted(unmapped_columns))
                )
            required_columns = {
                row[1]
                for row in target_info
                if row[3] and row[4] is None and not row[5]
            }
            missing_required = required_columns - source_columns
            if missing_required:
                raise RuntimeError(
                    f"Required destination columns are missing from source table {table}: "
                    + ", ".join(sorted(missing_required))
                )

            columns = [row[1] for row in target_info if row[1] in source_columns]
            column_sql = ", ".join(quote_identifier(column) for column in columns)
            placeholders = ", ".join("?" for _ in columns)
            select_sql = (
                f"SELECT {column_sql} FROM {quote_identifier(table)}"
            )
            insert_sql = (
                f"INSERT INTO {quote_identifier(table)} ({column_sql}) "
                f"VALUES ({placeholders})"
            )
            reader = source_connection.execute(select_sql)
            inserted = 0
            while rows := reader.fetchmany(500):
                target_connection.executemany(
                    insert_sql, [tuple(row[column] for column in columns) for row in rows]
                )
                inserted += len(rows)
            counts[table] = inserted

        for table, expected_count in counts.items():
            actual_count = target_connection.execute(
                f"SELECT COUNT(*) FROM {quote_identifier(table)}"
            ).fetchone()[0]
            if actual_count != expected_count:
                raise RuntimeError(
                    f"Row-count validation failed for {table}; migration was rolled back."
                )

        violations = target_connection.execute("PRAGMA foreign_key_check").fetchmany(10)
        if violations:
            raise RuntimeError(
                "Foreign-key validation failed in the destination; migration was rolled back."
            )
        target_connection.commit()
        target_connection.execute("PRAGMA foreign_keys=ON")
    except Exception:
        target_connection.rollback()
        raise
    finally:
        source_connection.close()
        target_connection.close()

    print(f"SQLite migration complete. Backup retained at: {backup}")
    print(f"New Django database created at: {destination}")
    print("Imported table row counts:")
    for table, count in sorted(counts.items()):
        print(f"  {table}: {count}")
    if source_tables & IGNORED_LEGACY_TABLES:
        print(
            "Skipped framework tables: "
            + ", ".join(sorted(source_tables & IGNORED_LEGACY_TABLES))
        )


if __name__ == "__main__":
    main()
