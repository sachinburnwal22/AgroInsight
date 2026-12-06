from django.conf import settings


class CorsMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.method == "OPTIONS":
            from django.http import HttpResponse

            response = HttpResponse(status=204)
        else:
            response = self.get_response(request)

        allowed_origins = getattr(settings, "CORS_ALLOWED_ORIGINS", [])
        request_origin = request.headers.get("Origin", "").rstrip("/")
        if allowed_origins:
            if request_origin in allowed_origins:
                response["Access-Control-Allow-Origin"] = request_origin
                response["Vary"] = "Origin"
        else:
            response["Access-Control-Allow-Origin"] = "*"

        response["Access-Control-Allow-Methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS"
        response["Access-Control-Allow-Headers"] = "Authorization, Content-Type, X-Requested-With, Accept"
        return response
