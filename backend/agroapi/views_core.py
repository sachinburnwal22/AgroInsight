import bcrypt
import hashlib
import json
import re
import secrets
from datetime import date

from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt

from .http import (
    as_dict,
    auth_required,
    json_data,
    object_or_404,
    optional_auth,
    response,
    user_data,
    validation_error,
)
from .models import (
    Crop,
    CroppingPattern,
    Farmer,
    Irrigation,
    LandHolding,
    PersonalAccessToken,
    Region,
)
from .services import generate_content

REGIONS = {
    "North India",
    "South India",
    "East India",
    "West India",
    "Central India",
}


def test(request):
    return response({"status": "success", "message": "Backend connected 🚀"})


@csrf_exempt
def register(request):
    if request.method != "POST":
        return response({"message": "Method not allowed."}, 405)
    data = json_data(request)
    if data is None:
        return validation_error({"request": ["The request body must be valid JSON."]})

    errors = {}
    name = data.get("name")
    email = data.get("email")
    password = data.get("password")
    if not isinstance(name, str) or not name.strip() or len(name) > 255:
        errors["name"] = ["The name field is required and may not exceed 255 characters."]
    if not isinstance(email, str) or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        errors["email"] = ["The email must be a valid email address."]
    elif Farmer.objects.filter(email__iexact=email).exists():
        errors["email"] = ["The email has already been taken."]
    if not isinstance(password, str) or len(password) < 8:
        errors["password"] = ["The password must be at least 8 characters."]
    elif data.get("password_confirmation") != password:
        errors["password"] = ["The password confirmation does not match."]
    region = data.get("region")
    if region not in REGIONS:
        errors["region"] = ["The selected region is invalid."]

    latitude = data.get("latitude")
    longitude = data.get("longitude")
    current_region = data.get("current_region")
    parsed_lat = None
    parsed_lng = None
    if latitude is not None and latitude != "":
        try:
            parsed_lat = float(latitude)
            if not -90 <= parsed_lat <= 90:
                raise ValueError
        except (TypeError, ValueError):
            errors["latitude"] = ["Latitude must be between -90 and 90."]
    if longitude is not None and longitude != "":
        try:
            parsed_lng = float(longitude)
            if not -180 <= parsed_lng <= 180:
                raise ValueError
        except (TypeError, ValueError):
            errors["longitude"] = ["Longitude must be between -180 and 180."]
    if current_region is not None and not isinstance(current_region, str):
        errors["current_region"] = ["The current_region field must be a string."]

    if errors:
        return validation_error(errors)

    user = Farmer.objects.create(
        name=name.strip(),
        email=email,
        password=bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode(),
        region=region,
        latitude=parsed_lat,
        longitude=parsed_lng,
        current_region=current_region.strip()[:255] if isinstance(current_region, str) and current_region.strip() else None,
    )
    token = create_token(user)
    return response(
        {
            "user": user_data(user),
            "token": token,
            "message": "User registered successfully",
        },
        201,
    )


@csrf_exempt
def login(request):
    if request.method != "POST":
        return response({"message": "Method not allowed."}, 405)
    data = json_data(request)
    if data is None:
        return validation_error({"request": ["The request body must be valid JSON."]})
    email, password = data.get("email"), data.get("password")
    errors = {}
    if not isinstance(email, str) or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        errors["email"] = ["The email must be a valid email address."]
    if not isinstance(password, str) or not password:
        errors["password"] = ["The password field is required."]
    if errors:
        return validation_error(errors)

    user = Farmer.objects.filter(email__iexact=email).first()
    valid = False
    if user:
        stored = user.password.encode()
        if stored.startswith(b"$2y$"):
            stored = b"$2b$" + stored[4:]
        try:
            valid = bcrypt.checkpw(password.encode(), stored)
        except ValueError:
            valid = False
    if not valid:
        return validation_error(
            {"email": ["The provided credentials do not match our records."]}
        )

    return response(
        {
            "user": user_data(user),
            "token": create_token(user),
            "message": "Login successful",
        }
    )


def create_token(user):
    secret = secrets.token_urlsafe(40)
    token = PersonalAccessToken.objects.create(
        tokenable_id=user.pk,
        name="auth_token",
        token=hashlib.sha256(secret.encode()).hexdigest(),
        abilities='["*"]',
    )
    return f"{token.pk}|{secret}"


@csrf_exempt
@auth_required
def logout(request):
    token_id = request.headers.get("Authorization", "").partition(" ")[2].partition("|")[0]
    PersonalAccessToken.objects.filter(pk=token_id, tokenable_id=request.farmer.pk).delete()
    return response({"message": "Logged out successfully"})


@auth_required
def current_user(request):
    return response({"user": user_data(request.farmer, with_counts=True)})


@csrf_exempt
@auth_required
def update_user(request):
    data = json_data(request)
    if data is None:
        data = request.POST
    errors = {}
    if "name" in data and (
        not isinstance(data["name"], str) or not data["name"] or len(data["name"]) > 255
    ):
        errors["name"] = ["The name must be a string with at most 255 characters."]
    if "region" in data and data["region"] not in REGIONS:
        errors["region"] = ["The selected region is invalid."]
    image = request.FILES.get("profile_image")
    if image and (image.size > 5 * 1024 * 1024 or not image.content_type.startswith("image/")):
        errors["profile_image"] = ["The profile image must be an image no larger than 5120 kilobytes."]
    if errors:
        return validation_error(errors)

    user = request.farmer
    if "name" in data:
        user.name = data["name"]
    if "region" in data:
        user.region = data["region"]
    if image:
        from django.conf import settings
        from pathlib import Path

        destination = Path("profiles") / f"{secrets.token_hex(16)}_{Path(image.name).name}"
        path = settings.MEDIA_ROOT / destination
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("wb") as target:
            for chunk in image.chunks():
                target.write(chunk)
        user.profile_image = f"/storage/{destination.as_posix()}"
    user.save()
    return response(
        {
            "user": user_data(user, with_counts=True),
            "message": "Profile updated successfully",
        }
    )


def serialize_region(region):
    try:
        land = as_dict(region.land_holding)
    except LandHolding.DoesNotExist:
        land = None
    irrigations = [as_dict(item) for item in region.irrigations.all()]
    patterns = []
    for pattern in region.cropping_patterns.select_related("crop"):
        item = as_dict(pattern)
        item["crop"] = as_dict(pattern.crop)
        patterns.append(item)
    return {
        **as_dict(region),
        "land_holding": land,
        "irrigations": irrigations,
        "cropping_patterns": patterns,
    }


def regions(request):
    return response({"data": [serialize_region(row) for row in Region.objects.all()]})


def region_detail(request, region_id):
    region, error = object_or_404(Region.objects, pk=region_id)
    if error:
        return error
    return response({"data": serialize_region(region)})


def crops(request):
    return response({"data": [as_dict(crop) for crop in Crop.objects.all()]})


def analytics(request):
    rows = [serialize_region(row) for row in Region.objects.all()]
    land_values, irrigation_values, crop_totals, irrigation_types, comparison = [], [], {}, {}, []
    for row in rows:
        land = row["land_holding"]
        land_size = round(land["avg_land_size"], 2) if land else 0
        if land:
            land_values.append(land_size)
        coverages = [item["coverage_percentage"] for item in row["irrigations"]]
        irrigation_values.extend(coverages)
        for irrigation in row["irrigations"]:
            key = irrigation.get("type") or "Unknown"
            stats = irrigation_types.setdefault(key, {"type": key, "count": 0, "total": 0})
            stats["count"] += 1
            stats["total"] += irrigation["coverage_percentage"]
        total_area, main_crop, main_area = 0, None, 0
        for pattern in row["cropping_patterns"]:
            crop_name = pattern["crop"].get("name") or "Unknown"
            area = pattern["area_percentage"]
            total_area += area
            crop_totals[crop_name] = crop_totals.get(crop_name, 0) + area
            if area > main_area:
                main_crop, main_area = crop_name, area
        comparison.append(
            {
                "region": row["name"],
                "soil_type": row["soil_type"],
                "climate": row["climate"],
                "avg_land_size": land_size,
                "average_irrigation_coverage": round(sum(coverages) / len(coverages), 2)
                if coverages
                else 0,
                "main_crop": main_crop,
                "total_crop_area": round(total_area, 2),
            }
        )
    sorted_crops = sorted(crop_totals.items(), key=lambda pair: pair[1], reverse=True)
    return response(
        {
            "data": {
                "summary": {
                    "total_regions": len(rows),
                    "average_land_size": round(sum(land_values) / len(land_values), 2)
                    if land_values
                    else 0,
                    "average_irrigation_coverage": round(sum(irrigation_values) / len(irrigation_values), 2)
                    if irrigation_values
                    else 0,
                    "most_common_crop": {
                        "name": sorted_crops[0][0] if sorted_crops else None,
                        "total_area_percentage": sorted_crops[0][1] if sorted_crops else 0,
                    },
                },
                "crop_distribution": [
                    {"name": name, "value": round(value, 2)} for name, value in sorted_crops
                ],
                "region_comparison": comparison,
                "irrigation_summary": [
                    {
                        "type": item["type"],
                        "count": item["count"],
                        "average_coverage": round(item["total"] / item["count"], 2),
                    }
                    for item in irrigation_types.values()
                ],
            }
        }
    )


def dashboard(request):
    rows = list(Region.objects.all())
    health = [row.health_score for row in rows]
    rainfall = []
    for row in rows:
        match = re.search(r"(\d+)-(\d+)", row.rainfall_range or "")
        if match:
            rainfall.append((int(match.group(1)) + int(match.group(2))) / 2)
    avg_rain = sum(rainfall) / len(rows) if rows else 0
    soil_moisture = min(95, max(40, round(avg_rain / 2300 * 100)))
    field_status = [
        {
            "name": row.name,
            "status": "Optimal" if row.health_score > 80 else ("Monitor" if row.health_score > 60 else "Action Needed"),
            "progress": row.health_score,
            "color": "primary" if row.health_score > 80 else ("accent" if row.health_score > 60 else "destructive"),
        }
        for row in rows
    ]
    return response(
        {
            "data": {
                "quick_stats": [
                    {"label": "Soil Moisture", "value": soil_moisture, "trend": "+2%", "color": "primary", "icon": "Droplet"},
                    {"label": "Total Regions", "value": len(rows), "trend": "Active", "color": "accent", "icon": "Map"},
                    {"label": "Crop Health", "value": round(sum(health) / len(health)) if health else 0, "trend": "+5%", "color": "secondary", "icon": "Leaf"},
                    {"label": "Total Crops", "value": Crop.objects.count(), "trend": "Monitored", "color": "primary", "icon": "Sprout"},
                ],
                "field_status": field_status,
            }
        }
    )


@csrf_exempt
def irrigation_start(request):
    data = json_data(request) or request.POST
    prompt = (
        f"Region: {data.get('region', 'Unknown')}\n"
        f"Irrigation: {data.get('irrigation', 0)}%\n"
        f"Crop: {data.get('crop', 'Unknown')}\n"
        "Should irrigation be started? Give short practical advice."
    )
    text = generate_content(prompt)
    action = "wait" if "wait" in text.lower() or "delay" in text.lower() else "start"
    return response({"action": action, "message": text})


@csrf_exempt
def spraying_schedule(request):
    data = json_data(request) or request.POST
    errors = {}
    if not data.get("crop"):
        errors["crop"] = ["The crop field is required."]
    try:
        date.fromisoformat(str(data.get("date")))
    except ValueError:
        errors["date"] = ["The date field is not a valid date."]
    if errors:
        return validation_error(errors)
    ai = generate_content(
        f"Crop: {data['crop']}, Date: {data['date']}\n"
        "Is this a good time for spraying? Give a suggestion and confirmation message."
    )
    return response(
        {"status": "success", "message": "Schedule saved successfully.", "ai_suggestion": ai}
    )


@csrf_exempt
def soil_analyze(request):
    data = json_data(request) or request.POST
    try:
        ph = float(data.get("ph"))
    except (TypeError, ValueError):
        return validation_error({"ph": ["The ph field is required and must be numeric."]})
    ai = generate_content(
        f"Soil pH is {ph}. Explain in simple terms and suggest improvements. Return JSON format "
        "with exact keys: 'soil_type', 'recommendation', 'suggested_crops' (array of strings). "
        "Do not use markdown backticks."
    )
    try:
        return response(json.loads(ai.replace("```json", "").replace("```", "")))
    except (json.JSONDecodeError, TypeError):
        return response({"soil_type": f"Unknown (pH: {ph:g})", "recommendation": ai, "suggested_crops": []})


@csrf_exempt
def report_generate(request):
    data = json_data(request) or request.POST
    region = data.get("region", "Global")
    report_type = data.get("report_type", "General Overview")
    prompt = (
        f"Generate a '{report_type}' report for the region '{region}' based on this agricultural "
        f"data: {json.dumps(data.get('data'))}. Return JSON format with exact keys: "
        "'summary', 'issues', 'recommendations'. Do not use markdown backticks. "
        f"Make sure the response is highly specific to {region} and the requested {report_type}."
    )
    ai = generate_content(prompt)
    try:
        return response(json.loads(ai.replace("```json", "").replace("```", "")))
    except (json.JSONDecodeError, TypeError):
        return response(
            {
                "summary": f"{report_type} generated for {region} based on current dashboard data.",
                "issues": "Data could not be deeply analyzed.",
                "recommendations": ai,
            }
        )


@csrf_exempt
def alert_store(request):
    data = json_data(request) or request.POST
    errors = {}
    for field in ("irrigation_threshold", "temperature_threshold"):
        try:
            float(data.get(field))
        except (TypeError, ValueError):
            errors[field] = [f"The {field} field is required and must be numeric."]
    if errors:
        return validation_error(errors)
    ai = generate_content(
        f"If irrigation drops below {data['irrigation_threshold']}% or temperature exceeds "
        f"{data['temperature_threshold']}°C, generate a short, urgent warning message to the farmer."
    )
    return response({"status": "success", "message": ai})


@csrf_exempt
def weather_view(request):
    from .views_external import weather_view_impl

    return weather_view_impl(request)
