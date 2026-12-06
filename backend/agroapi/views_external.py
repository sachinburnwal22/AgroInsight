import json
import logging
import math
import random
from datetime import datetime

import requests
from django.db.models import Q
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt

from .http import auth_required, json_data, optional_auth, response, validation_error
from .models import CropRecommendation, Farmer, Product, RecommendedProduct, WeatherAlert
from .services import generate_content
from .views_core import as_dict

logger = logging.getLogger(__name__)

COORDINATES = {
    "Maharashtra": {"lat": 19.75, "lng": 75.71},
    "Punjab": {"lat": 31.14, "lng": 75.34},
    "Uttar Pradesh": {"lat": 26.84, "lng": 80.94},
    "Madhya Pradesh": {"lat": 22.97, "lng": 78.65},
    "Karnataka": {"lat": 15.31, "lng": 75.71},
}


@csrf_exempt
def weather_view(request):
    return weather_view_impl(request)


def weather_view_impl(request):
    data = json_data(request) or request.POST or {}
    region = data.get("region", "Maharashtra")
    coords = COORDINATES.get(region, COORDINATES["Maharashtra"])
    try:
        result = requests.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": coords["lat"],
                "longitude": coords["lng"],
                "current_weather": "true",
                "hourly": "relative_humidity_2m,precipitation_probability",
                "timezone": "auto",
            },
            timeout=10,
        )
        result.raise_for_status()
        weather = result.json()
        current, hourly = weather.get("current_weather", {}), weather.get("hourly", {})
        temp = current.get("temperature", 30)
        wind = current.get("windspeed", 10)
        humidity = (hourly.get("relative_humidity_2m") or [60])[0]
        rain = (hourly.get("precipitation_probability") or [10])[0]
    except (requests.RequestException, ValueError, KeyError, IndexError):
        temp, humidity, rain, wind = (
            random.randint(22, 38),
            random.randint(40, 90),
            random.randint(0, 100),
            random.randint(5, 20),
        )
    advice = generate_content(
        f"Region: {region}. Weather: {temp}°C, humidity {humidity}%, wind speed {wind} km/h, "
        f"rain chance {rain}%. Give concise farming advice based on these exact current conditions."
    )
    return response(
        {
            "temp": temp,
            "humidity": humidity,
            "rain_chance": rain,
            "wind_speed": wind,
            "region": region,
            "coords": coords,
            "advice": advice,
        }
    )


@csrf_exempt
def update_location(request):
    data = json_data(request) or request.POST
    errors = {}
    for field in ("latitude", "longitude"):
        try:
            float(data.get(field))
        except (TypeError, ValueError):
            errors[field] = [f"The {field} field is required and must be numeric."]
    if "current_region" in data and data["current_region"] is not None and not isinstance(data["current_region"], str):
        errors["current_region"] = ["The current_region field must be a string."]
    if errors:
        return validation_error(errors)

    user = optional_auth(request)
    latitude, longitude = float(data["latitude"]), float(data["longitude"])
    if user:
        user.latitude = latitude
        user.longitude = longitude
        user.current_region = data.get("current_region") or user.current_region
        user.save(update_fields=["latitude", "longitude", "current_region", "updated_at"])
        message = "User location updated successfully."
    else:
        message = "Guest coordinates logged (not saved to database)."
    return response(
        {
            "status": "success",
            "message": message,
            "data": {
                "latitude": latitude,
                "longitude": longitude,
                "region": data.get("current_region"),
            },
        }
    )


@csrf_exempt
def live_weather(request):
    user = optional_auth(request)
    lat, lng = request.GET.get("latitude"), request.GET.get("longitude")
    if not lat or not lng:
        if user and user.latitude is not None and user.longitude is not None:
            lat, lng = user.latitude, user.longitude
        else:
            lat, lng = 18.5204, 73.8567
    try:
        lat, lng = float(lat), float(lng)
        if (
            not math.isfinite(lat)
            or not math.isfinite(lng)
            or not -90 <= lat <= 90
            or not -180 <= lng <= 180
        ):
            raise ValueError
    except (TypeError, ValueError):
        return validation_error(
            {"location": ["Latitude must be between -90 and 90 and longitude between -180 and 180."]}
        )
    try:
        result = requests.get(
            "https://api.open-meteo.com/v1/forecast",
            params={
                "latitude": lat,
                "longitude": lng,
                "current_weather": "true",
                "hourly": "relative_humidity_2m,precipitation_probability,precipitation",
                "timezone": "auto",
            },
            timeout=10,
        )
        result.raise_for_status()
        data = result.json()
        current, hourly = data.get("current_weather", {}), data.get("hourly", {})
        current_time = datetime.fromisoformat(current["time"])
        hourly_times = [datetime.fromisoformat(value) for value in hourly["time"]]
        current_hour_index = min(
            range(len(hourly_times)),
            key=lambda index: abs((hourly_times[index] - current_time).total_seconds()),
        )
        measurements = {
            "temp": float(current["temperature"]),
            "wind_speed": float(current["windspeed"]),
            "humidity": float(hourly["relative_humidity_2m"][current_hour_index]),
            "rain_chance": float(hourly["precipitation_probability"][current_hour_index]),
            "precipitation": float(hourly["precipitation"][current_hour_index]),
        }
        if not all(math.isfinite(value) for value in measurements.values()):
            raise ValueError("Open-Meteo returned a non-finite weather measurement.")
        return response(
            {
                "status": "success",
                **measurements,
                "latitude": lat,
                "longitude": lng,
            }
        )
    except (requests.RequestException, AttributeError, TypeError, ValueError, KeyError, IndexError):
        logger.warning("Open-Meteo did not return a usable live weather snapshot.", exc_info=True)
        return response(
            {
                "status": "mock_success",
                "temp": 31.5,
                "wind_speed": 8.4,
                "humidity": 52,
                "rain_chance": 15,
                "precipitation": 0.0,
                "latitude": lat,
                "longitude": lng,
            }
        )


@csrf_exempt
def weather_alerts(request):
    lat, lng = request.GET.get("latitude", 18.5204), request.GET.get("longitude", 73.8567)
    simulate, region = request.GET.get("simulate"), request.GET.get("region", "Maharashtra")
    try:
        temp = float(request.GET.get("temp", 28.0))
        wind = float(request.GET.get("wind_speed", 12.0))
        humidity = int(request.GET.get("humidity", 60))
        rain = int(request.GET.get("rain_chance", 10))
    except ValueError:
        return validation_error({"weather": ["Weather query parameters must be numeric."]})

    alert_type, severity, message = None, "info", ""
    simulated = {
        "flood": ("Flood Warning", "severe", "⚠️ Extreme precipitation and rising water levels detected. Avoid low-lying fields and pause irrigation."),
        "cyclone": ("Cyclone Alert", "severe", "⚠️ Cyclone and storm winds exceeding 65km/h expected in the next 12 hours. Secure greenhouse structures and farming equipment."),
        "heatwave": ("Heatwave Warning", "severe", "⚠️ Extreme temperatures above 43°C detected. Soil moisture evaporating rapidly. Irrigate early morning or evening to reduce crop shock."),
        "drought": ("Drought Warning", "moderate", "⚠️ Prolonged dry spells and high evaporation rates detected. Implement mulch and drip irrigation systems."),
    }
    if simulate:
        alert_type, severity, message = simulated.get(simulate, (None, "info", ""))
    elif temp > 42:
        alert_type, severity, message = "Heatwave Warning", "severe", f"⚠️ Extreme heatwave detected: Temperature reached {temp}°C."
    elif wind > 55:
        alert_type, severity, message = "Cyclone/Storm Alert", "severe", f"⚠️ Cyclone risk: Gale winds of {wind} km/h detected."
    elif rain > 85:
        alert_type, severity, message = "Flood Warning", "severe", f"⚠️ Flood Alert: High likelihood of flooding with {rain}% rain probability."
    elif temp > 35 and humidity < 20:
        alert_type, severity, message = "Drought Risk", "moderate", f"⚠️ Drought Warning: Low relative humidity ({humidity}%) and high temperatures."

    guide = ""
    if alert_type:
        guide = generate_content(
            f"Location: {region} (lat: {lat}, lng: {lng}). Weather: Temp {temp}°C, Wind {wind} km/h, "
            f"Humidity {humidity}%, rain chance {rain}%. Danger warning active: {alert_type} "
            f"({message}). Explain in 2 bullet points the direct risk this poses to agricultural "
            "crops and list 3 concise, farmer-friendly preventive measures. Keep it short and actionable."
        )
        if not guide or "AI Error:" in guide:
            guide = (
                "• Crop Risk: Extreme weather can damage crops, reduce yields, and affect soil conditions.\n"
                "• Crop Risk: Farm structures and stored produce may be at risk.\n\nPreventive Measures:\n"
                "1. Follow local weather and agriculture department advisories.\n"
                "2. Protect crops and equipment before the event.\n"
                "3. Avoid unnecessary irrigation or spraying during severe conditions."
            )
        user = optional_auth(request)
        if user:
            WeatherAlert.objects.create(
                user_id=user.pk,
                alert_type=alert_type,
                severity=severity,
                message=f"{message} AI Guide: {guide[:500]}",
            )
    return response(
        {
            "status": "success",
            "alert_active": bool(alert_type),
            "alert_type": alert_type,
            "severity": severity,
            "message": message,
            "ai_prevention_guide": guide,
        }
    )


@csrf_exempt
def crop_recommendations(request):
    args = request.GET
    errors = {}
    numeric_ranges = {
        "latitude": (-90, 90),
        "longitude": (-180, 180),
        "temp": (-80, 60),
        "humidity": (0, 100),
        "wind_speed": (0, 500),
        "rain_chance": (0, 100),
        "precipitation": (0, 2000),
    }
    measurements = {}
    for field, (minimum, maximum) in numeric_ranges.items():
        value = args.get(field)
        try:
            number = float(value)
            if not math.isfinite(number) or not minimum <= number <= maximum:
                raise ValueError
            measurements[field] = number
        except (TypeError, ValueError):
            errors[field] = [f"The {field} field is required and must be between {minimum} and {maximum}."]

    soil, region = args.get("soil_type", "").strip(), args.get("region", "").strip()
    if not soil or len(soil) > 100:
        errors["soil_type"] = ["A soil type is required and may not exceed 100 characters."]
    if not region or len(region) > 100:
        errors["region"] = ["A region is required and may not exceed 100 characters."]
    if errors:
        return validation_error(errors)

    observed_at = timezone.now()
    prompt = (
        "Act as a cautious agricultural advisor. Recommend exactly 3 crops for this farm using "
        "the farmer-provided location, soil, and the fresh observed weather snapshot below. "
        "Observed weather is a momentary measurement, not seasonal or annual climate data; "
        "do not convert it into annual rainfall, claim a forecast, or invent missing soil or "
        "farm information. Treat suitability and yield as approximate estimates, not guarantees, "
        "and explain how the supplied conditions affect each recommendation.\n"
        f"Region: {region}\n"
        f"Coordinates: latitude {measurements['latitude']}, longitude {measurements['longitude']}\n"
        f"Soil type selected by farmer: {soil}\n"
        f"Weather observed at {observed_at.isoformat()}: "
        f"temperature {measurements['temp']}°C, humidity {measurements['humidity']}%, "
        f"wind speed {measurements['wind_speed']} km/h, "
        f"rain probability {measurements['rain_chance']}%, "
        f"current precipitation {measurements['precipitation']} mm.\n"
        "Return ONLY a JSON array of 3 objects. Each object must have exactly these fields: "
        "'crop_name' (string), 'suitability_percentage' (integer from 0 to 100), "
        "'yield' (clearly approximate range as a string), 'season' (string), "
        "'reason' (one concise sentence grounded in the supplied inputs), and 'emoji' (string)."
    )
    ai = generate_content(prompt)
    if not ai or ai.startswith("AI Error:"):
        logger.error("Live crop recommendations unavailable: Gemini did not return a response.")
        return response(
            {"status": "error", "message": "The Gemini AI service is temporarily unavailable. Try again shortly; if it continues, check the backend Gemini configuration."},
            503,
        )
    try:
        start, end = ai.index("["), ai.rindex("]")
        items = json.loads(ai[start : end + 1])
        if not isinstance(items, list) or len(items) != 3:
            raise ValueError
        validated_items = []
        seen_crops = set()
        for item in items[:3]:
            if not isinstance(item, dict):
                raise ValueError
            crop_name = item.get("crop_name")
            suitability = item.get("suitability_percentage")
            if (
                not isinstance(crop_name, str)
                or not crop_name.strip()
                or isinstance(suitability, bool)
                or not isinstance(suitability, (int, float))
                or not math.isfinite(suitability)
                or not 0 <= suitability <= 100
            ):
                raise ValueError
            crop_key = crop_name.strip().casefold()
            if crop_key in seen_crops:
                continue
            seen_crops.add(crop_key)
            fields = ("yield", "season", "reason", "emoji")
            if any(not isinstance(item.get(field), str) or not item[field].strip() for field in fields):
                raise ValueError
            validated_items.append(
                {
                    "crop_name": crop_name.strip(),
                    "suitability_percentage": round(suitability),
                    "yield": item["yield"].strip(),
                    "season": item["season"].strip(),
                    "reason": item["reason"].strip(),
                    "emoji": item["emoji"].strip(),
                }
            )
        if len(validated_items) != 3:
            raise ValueError
    except (ValueError, json.JSONDecodeError):
        logger.error("Gemini returned invalid live crop recommendation data.")
        return response(
            {"status": "error", "message": "The AI returned invalid recommendations. Please query again."},
            502,
        )

    user = optional_auth(request)
    if user:
        CropRecommendation.objects.filter(user_id=user.pk).delete()
        CropRecommendation.objects.bulk_create(
            [
                CropRecommendation(user_id=user.pk, crop_name=item["crop_name"], reason=item.get("reason", ""))
                for item in validated_items
            ]
        )
    return response(
        {
            "status": "success",
            "data": validated_items,
            "weather": {
                "region": region,
                "soil_type": soil,
                "observed_at": observed_at.isoformat(),
                "latitude": measurements["latitude"],
                "longitude": measurements["longitude"],
                "temp": measurements["temp"],
                "humidity": measurements["humidity"],
                "wind_speed": measurements["wind_speed"],
                "rain_chance": measurements["rain_chance"],
                "precipitation": measurements["precipitation"],
            },
            "generated_at": timezone.now().isoformat(),
        }
    )


@csrf_exempt
def product_recommendations(request):
    crops = request.GET.get("crops", "Wheat,Cotton")
    if not crops.strip() or len(crops) > 500:
        return validation_error({"crops": ["Crop names are required and may not exceed 500 characters."]})
    prompt = (
        f"At the time of this request, for growing these crops: {crops} in India, suggest 1 optimal fertilizer product name, "
        "1 pesticide product name, and 1 fungicide product name. Format your output strictly as "
        "a JSON array where each object has fields exactly: 'product_name', 'category' "
        "('fertilizer', 'pesticide', or 'fungicide'), and 'reason'. Respond with ONLY valid JSON "
        "array content without markdown code blocks."
    )
    ai = generate_content(prompt)
    if not ai or ai.startswith("AI Error:"):
        logger.error("Live product recommendations unavailable: Gemini did not return a response.")
        return response(
            {"status": "error", "message": "The Gemini AI service is temporarily unavailable. Try again shortly; if it continues, check the backend Gemini configuration."},
            503,
        )
    try:
        items = json.loads(ai[ai.index("[") : ai.rindex("]") + 1])
        if not isinstance(items, list) or len(items) != 3:
            raise ValueError
        validated_items = []
        for item in items[:3]:
            if not isinstance(item, dict):
                raise ValueError
            name, category, reason = (
                item.get("product_name"),
                item.get("category"),
                item.get("reason"),
            )
            if (
                not isinstance(name, str)
                or not name.strip()
                or category not in ("fertilizer", "pesticide", "fungicide")
                or not isinstance(reason, str)
                or not reason.strip()
            ):
                raise ValueError
            validated_items.append(
                {
                    "product_name": name.strip(),
                    "category": category,
                    "reason": reason.strip(),
                }
            )
        if len(validated_items) != 3:
            raise ValueError
    except (ValueError, json.JSONDecodeError):
        logger.error("Gemini returned invalid live product recommendation data.")
        return response(
            {"status": "error", "message": "The AI returned invalid product recommendations. Please query again."},
            502,
        )
    matched, user, used_product_ids = [], optional_auth(request), set()
    for item in validated_items:
        name, category = item["product_name"], item["category"]
        base_qs = Product.objects.select_related("shop").filter(stock__gt=0)
        product = (
            base_qs.exclude(id__in=used_product_ids)
            .filter(
                Q(name__icontains=name)
                | Q(description__icontains=name)
                | Q(name__icontains=category)
                | Q(description__icontains=category)
            )
            .first()
        )
        if not product:
            products = Product.objects.select_related("shop").exclude(id__in=used_product_ids)
            if category in ("fertilizer", "pesticide", "fungicide"):
                product = products.filter(shop_id=1).first()
            if not product:
                product = products.first() or Product.objects.select_related("shop").first()
        if product:
            used_product_ids.add(product.id)
            matched.append(
                {
                    "product_name": name,
                    "category": category,
                    "reason": item.get("reason", ""),
                    "shop_product_name": product.name,
                    "price": product.price,
                    "stock": product.stock,
                    "image": product.image,
                    "shop_id": product.shop_id,
                    "shop_name": product.shop.name,
                    "shop_position": {"x": product.shop.position_x, "z": product.shop.position_z},
                }
            )
            if user:
                RecommendedProduct.objects.create(
                    user_id=user.pk, product_name=product.name, shop_id=product.shop_id
                )
    return response({"status": "success", "data": matched})
