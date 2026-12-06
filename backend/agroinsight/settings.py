
import os
from pathlib import Path

from dotenv import load_dotenv
from django.core.exceptions import ImproperlyConfigured


# --------------------------------------------------
# BASE DIRECTORY & ENVIRONMENT CONFIGURATION
# --------------------------------------------------

BASE_DIR = Path(__file__).resolve().parent.parent

# Load environment variables from .env
load_dotenv(BASE_DIR / ".env")


# --------------------------------------------------
# LOCAL ENVIRONMENT VARIABLES (.env.local)
# --------------------------------------------------

LOCAL_ENV_FILE = BASE_DIR / ".env.local"

LOCAL_ENV_KEYS = {
    "GEMINI_API_KEY",
    "GEMINI_MODEL",
    "RAZORPAY_KEY_ID",
    "RAZORPAY_KEY_SECRET",
}

if LOCAL_ENV_FILE.is_file():
    for line in LOCAL_ENV_FILE.read_text(
        encoding="utf-8-sig"
    ).splitlines():

        name, separator, value = line.partition("=")
        name = name.strip()

        if (
            not separator
            or name not in LOCAL_ENV_KEYS
            or name in os.environ
        ):
            continue

        value = value.strip()

        if (
            len(value) >= 2
            and value[0] == value[-1]
            and value[0] in {"'", '"'}
        ):
            value = value[1:-1]

        os.environ[name] = value


# --------------------------------------------------
# DJANGO SECURITY SETTINGS
# --------------------------------------------------

DEBUG = os.environ.get(
    "DJANGO_DEBUG", "true"
).lower() == "true"

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY")

if not SECRET_KEY:
    if not DEBUG:
        raise ImproperlyConfigured(
            "DJANGO_SECRET_KEY must be configured "
            "when DJANGO_DEBUG is false."
        )

    SECRET_KEY = "local-development-only-change-before-deployment"


ALLOWED_HOSTS = [
    host.strip()
    for host in os.environ.get(
        "DJANGO_ALLOWED_HOSTS",
        "127.0.0.1,localhost,testserver"
    ).split(",")
    if host.strip()
]

for _platform_host_var in ("RENDER_EXTERNAL_HOSTNAME", "RAILWAY_PUBLIC_DOMAIN"):
    _platform_host = os.environ.get(_platform_host_var, "").strip()
    if _platform_host and _platform_host not in ALLOWED_HOSTS:
        ALLOWED_HOSTS.append(_platform_host)

CORS_ALLOWED_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in os.environ.get("CORS_ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
]

if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")


# --------------------------------------------------
# INSTALLED APPLICATIONS
# --------------------------------------------------

INSTALLED_APPS = [
    "django.contrib.contenttypes",
    "django.contrib.staticfiles",
    "agroapi",
]


# --------------------------------------------------
# MIDDLEWARE
# --------------------------------------------------

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "agroapi.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
]


# --------------------------------------------------
# URL & APPLICATION CONFIGURATION
# --------------------------------------------------

ROOT_URLCONF = "agroinsight.urls"

TEMPLATES = []

WSGI_APPLICATION = "agroinsight.wsgi.application"

ASGI_APPLICATION = "agroinsight.asgi.application"


# --------------------------------------------------
# DATABASE CONFIGURATION
# --------------------------------------------------

DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()

if DATABASE_URL:
    import dj_database_url

    DATABASES = {
        "default": dj_database_url.parse(
            DATABASE_URL,
            conn_max_age=600,
            ssl_require=os.environ.get("DB_SSL_REQUIRE", "false").lower() == "true",
        )
    }
else:
    DATABASE_PATH = Path(
        os.environ.get(
            "AGRO_DJANGO_DB",
            str(BASE_DIR / "migration_data" / "django.sqlite3")
        )
    )

    DATABASE_PATH.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": str(DATABASE_PATH),
            "OPTIONS": {
                "timeout": 20
            },
        }
    }

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"


# --------------------------------------------------
# INTERNATIONALIZATION
# --------------------------------------------------

USE_TZ = True

TIME_ZONE = "Asia/Kolkata"

LANGUAGE_CODE = "en-in"


# --------------------------------------------------
# STATIC & MEDIA FILES
# --------------------------------------------------

STATIC_URL = "static/"

STATIC_ROOT = BASE_DIR / "staticfiles"

MEDIA_URL = "/storage/"

MEDIA_ROOT = BASE_DIR / "storage" / "app" / "public"
MEDIA_ROOT.mkdir(parents=True, exist_ok=True)


# --------------------------------------------------
# GEMINI AI CONFIGURATION
# --------------------------------------------------

GEMINI_API_KEY = os.environ.get(
    "GEMINI_API_KEY", ""
)

GEMINI_MODEL = os.environ.get(
    "GEMINI_MODEL",
    "gemini-3-flash-preview"
)


# --------------------------------------------------
# RAZORPAY CONFIGURATION
# --------------------------------------------------

RAZORPAY_KEY_ID = os.environ.get(
    "RAZORPAY_KEY_ID", ""
)

RAZORPAY_KEY_SECRET = os.environ.get(
    "RAZORPAY_KEY_SECRET", ""
)
