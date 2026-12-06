# AgroInsight Django API

The Django API replaces Laravel for the existing Next.js client. It keeps the `/api` route prefix and bearer-token header convention and uses Python 3.12 with Django 5.2.

## Local setup

```powershell
cd backend
python -m pip install -r requirements.txt
$env:DJANGO_DEBUG = "true"
$env:DJANGO_SECRET_KEY = "replace-with-a-local-development-key"
python manage.py migrate
python manage.py runserver 127.0.0.1:8000
```

The API is available at `http://127.0.0.1:8000/api/`. Django defaults to the new `backend/migration_data/django.sqlite3` database; override it with `AGRO_DJANGO_DB` when you need a separate destination. Optional integration settings are supplied through process environment variables:

- `GEMINI_API_KEY` and `GEMINI_MODEL`
- `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`
- `DJANGO_ALLOWED_HOSTS`, `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`

The Django service does not load or inspect the legacy `backend/.env`. Do not copy secrets into source control or test output.

## Existing data and preserved files

The Laravel application source and runtime dependencies have been retired. The original SQLite files, `.env`, storage/uploads, and nested Git metadata are intentionally preserved and are not used by Django.

The confirmed source database was copied read-only to `migration_data/laravel-source-backup.sqlite3`, then imported into `migration_data/django.sqlite3`. The import checked source integrity, mapped application tables/columns, target row counts, and foreign keys. Laravel framework cache, queue, browser-session, and password-reset tables were intentionally not migrated; bearer-token records are supported by the Django schema.

For any future migration, identify the exact active source database first and choose new, unused backup and destination paths:

```powershell
python scripts/migrate_sqlite.py `
  --source "C:\path\to\confirmed-source.sqlite" `
  --backup "C:\path\to\safe-backup.sqlite" `
  --destination "C:\path\to\new-django.sqlite3"
```

The utility refuses to overwrite an existing backup or destination, opens the source read-only, retains a SQLite backup, checks for unmapped application tables/columns, and validates foreign keys. Never remove or overwrite the preserved `.env` or original SQLite files as part of routine Django operation.

## API areas

- Authentication, profile, regions, analytics, dashboard, weather, and agricultural advice
- Communities, posts, comments, likes, chat history, invitations, and co-explore sessions
- Shops, products, carts, payment orders, and recommendations
- News, saved articles, schemes, government alerts, RSS synchronization, and Gemini summaries

The Next.js frontend remains in `../frontend`; the separate Socket.IO service is in `../socket-server`.

## Verification

The target runtime is Python 3.12. The local environment only had Python 3.10.11 available, so verification in this workspace used that interpreter; install Python 3.12 before deploying or certifying the target runtime.

Run the API compatibility tests using the configured Python environment:

```powershell
$env:DJANGO_DEBUG = "true"
python manage.py check
python manage.py test agroapi
python manage.py makemigrations --check --dry-run
```

Tests use Django's isolated test database and must not point `AGRO_DJANGO_DB` at a user database.
