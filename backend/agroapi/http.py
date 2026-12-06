import json
from functools import wraps

from django.http import JsonResponse
from django.utils import timezone

from .models import Farmer, PersonalAccessToken


def json_data(request):
    if request.content_type and "application/json" in request.content_type:
        try:
            data = json.loads(request.body or b"{}")
        except (json.JSONDecodeError, UnicodeDecodeError):
            return None
        return data if isinstance(data, dict) else None
    return request.POST


def response(data, status=200):
    return JsonResponse(data, status=status, safe=not isinstance(data, list))


def validation_error(fields):
    return response({"message": "The given data was invalid.", "errors": fields}, 422)


def user_data(user, with_counts=False):
    data = {
        "id": user.pk,
        "name": user.name,
        "email": user.email,
        "email_verified_at": user.email_verified_at,
        "region": user.region,
        "current_region": user.current_region,
        "latitude": user.latitude,
        "longitude": user.longitude,
        "profile_image": user.profile_image,
        "created_at": user.created_at,
        "updated_at": user.updated_at,
    }
    if with_counts:
        data["posts_count"] = user.posts.count()
        data["communities_count"] = user.communities.count()
    return data


def authenticate(request):
    authorization = request.headers.get("Authorization", "")
    scheme, _, plain = authorization.partition(" ")
    if scheme.lower() != "bearer" or not plain:
        return None

    token_id, separator, secret = plain.partition("|")
    if not separator or not token_id.isdigit() or not secret:
        return None

    try:
        token = PersonalAccessToken.objects.get(pk=int(token_id))
        user = Farmer.objects.get(pk=token.tokenable_id)
    except (PersonalAccessToken.DoesNotExist, Farmer.DoesNotExist, ValueError):
        return None

    import hashlib

    if not hashlib.sha256(secret.encode()).hexdigest() == token.token:
        return None
    if token.expires_at and token.expires_at <= timezone.now():
        return None
    token.last_used_at = timezone.now()
    token.save(update_fields=["last_used_at", "updated_at"])
    return user


def auth_required(view):
    @wraps(view)
    def wrapped(request, *args, **kwargs):
        request.farmer = authenticate(request)
        if request.farmer is None:
            return response({"message": "Unauthenticated."}, 401)
        return view(request, *args, **kwargs)

    return wrapped


def optional_auth(request):
    request.farmer = authenticate(request)
    return request.farmer


def as_dict(obj):
    return {field.attname: getattr(obj, field.attname) for field in obj._meta.concrete_fields}


def object_or_404(queryset, **filters):
    try:
        return queryset.get(**filters), None
    except queryset.model.DoesNotExist:
        return None, response({"message": "Not found."}, 404)
