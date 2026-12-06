from django.conf import settings
from django.http import JsonResponse
from django.urls import include, path, re_path
from django.views.static import serve


def health_check(_request):
    return JsonResponse({"status": "ok", "service": "agroinsight-backend"})


urlpatterns = [
    path("", health_check, name="root-health"),
    path("health", health_check, name="health"),
    path("api/", include("agroapi.urls")),
    re_path(r"^storage/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT}),
]
