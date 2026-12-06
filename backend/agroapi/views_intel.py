import re
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone as datetime_timezone

import requests
from django.core.cache import cache
from django.db.models import Q
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt

from .http import auth_required, json_data, optional_auth, response, validation_error
from .models import (
    CropRecommendation,
    Farmer,
    GovernmentAlert,
    GovernmentScheme,
    NewsArticle,
    SavedArticle,
)
from .services import generate_content
from .views_core import as_dict


NEWS_IMAGES = {
    "MSP": "https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&q=80&w=800",
    "Insurance": "https://images.unsplash.com/photo-1500937386664-56d1dfef3854?auto=format&fit=crop&q=80&w=800",
    "Weather": "https://images.unsplash.com/photo-1534274988757-a28bf1a57c17?auto=format&fit=crop&q=80&w=800",
    "Technology": "https://images.unsplash.com/photo-1628157582853-a796fa650a6a?auto=format&fit=crop&q=80&w=800",
    "Organic farming": "https://images.unsplash.com/photo-1599599810769-bcde5a160d32?auto=format&fit=crop&q=80&w=800",
    "Crops": "https://images.unsplash.com/photo-1530595467537-0b5996c41f2d?auto=format&fit=crop&q=80&w=800",
}


def determine_category(text):
    text = text.lower()
    categories = (
        ("MSP", ("msp", "price", "procurement", "mandi")),
        ("Insurance", ("insurance", "bima", "damage")),
        ("Weather", ("weather", "rain", "monsoon", "drought", "heatwave")),
        ("Technology", ("technology", "drone", "machinery", "tractor")),
        ("Organic farming", ("organic", "natural farming", "fertilizer", "pesticide")),
    )
    for category, keywords in categories:
        if any(keyword in text for keyword in keywords):
            return category
    return "Crops"


def _fallback_articles():
    now = timezone.now()
    return [
        {
            "title": "Government Announces Mega Subsidies for Drip Irrigation Systems in 2026",
            "summary": "The Ministry of Agriculture announced a 55% direct financial subsidy for small-scale farmers installing modern drip lines.",
            "content": "Small and marginal farmers across the nation can now avail up to 55% subsidy on drip and sprinkler installation systems. Eligible farmers apply through the central portal.",
            "url": "https://example.com/drip-irrigation-subsidy-2026",
            "image": NEWS_IMAGES["Organic farming"],
            "source": "Ministry of Agriculture",
            "category": "Organic farming",
            "published_at": now - timedelta(hours=2),
            "is_trending": True,
        },
        {
            "title": "MSP for Wheat Hiked by 7% Ahead of Rabi Sowing Season",
            "summary": "The CCEA approved a 7% increase in the Minimum Support Price for wheat, raising it to ₹2,425 per quintal.",
            "content": "The new rate is fixed at ₹2,425 per quintal. Similar hikes have been announced for mustard, barley, and gram during the Rabi cycle.",
            "url": "https://example.com/msp-wheat-hike-rabi",
            "image": NEWS_IMAGES["MSP"],
            "source": "PIB India",
            "category": "MSP",
            "published_at": now - timedelta(hours=5),
            "is_trending": True,
            "state": "Punjab",
            "crop": "Wheat",
        },
        {
            "title": "AI and Drones Revolutionize Crop Health Monitoring in Punjab",
            "summary": "Punjab farmers are adopting AI-powered drones to survey fields and reduce pesticide and irrigation costs.",
            "content": "Multispectral cameras and AI models help identify nutrient deficiencies, water stress, and pest infestations earlier.",
            "url": "https://example.com/ai-drones-punjab-farming",
            "image": NEWS_IMAGES["Technology"],
            "source": "AgriTech Today",
            "category": "Technology",
            "published_at": now - timedelta(days=1),
            "is_trending": False,
            "state": "Punjab",
            "crop": "Wheat",
        },
        {
            "title": "IMD Predicts Normal Southwest Monsoon with Timely Onset",
            "summary": "The IMD long-range forecast predicts normal rainfall at 98% of the long-period average.",
            "content": "Farmers in rainfed zones are advised to prepare nursery beds for paddy ahead of monsoon sowing.",
            "url": "https://example.com/imd-monsoon-forecast",
            "image": NEWS_IMAGES["Weather"],
            "source": "IMD Bulletin",
            "category": "Weather",
            "published_at": now - timedelta(days=2),
            "is_trending": False,
        },
        {
            "title": "Maharashtra Launches Organic Farming Clusters in Vidarbha",
            "summary": "The state government is establishing 250 organic farming clusters under the PKVY scheme.",
            "content": "Farmers receive training, bio-fertilizers, organic seeds, certification support, and incentives for transitioning.",
            "url": "https://example.com/maharashtra-organic-farming-vidarbha",
            "image": NEWS_IMAGES["Crops"],
            "source": "Maharashtra Agri News",
            "category": "Organic farming",
            "published_at": now - timedelta(days=3),
            "is_trending": False,
            "state": "Maharashtra",
        },
    ]


def sync_news():
    if cache.get("news_sync_count") is not None:
        return cache.get("news_sync_count")
    inserted = 0
    feeds = (
        ("https://pib.gov.in/RssMain.aspx?ModId=3&Lang=1", "PIB India"),
        ("https://pib.gov.in/RssMain.aspx?ModId=3&Lang=2", "PIB Hindi"),
    )
    for feed_url, source in feeds:
        try:
            result = requests.get(feed_url, timeout=10)
            result.raise_for_status()
            root = ET.fromstring(result.content)
            for item in root.findall(".//item"):
                title = (item.findtext("title") or "").strip()
                link = (item.findtext("link") or item.findtext("guid") or "").strip()
                description = re.sub(r"<[^>]*>", "", item.findtext("description") or "").strip()
                if not title or NewsArticle.objects.filter(Q(title=title) | Q(url=link)).exists():
                    continue
                try:
                    parsed = datetime.strptime(
                        item.findtext("pubDate") or "", "%a, %d %b %Y %H:%M:%S %z"
                    )
                    published = parsed.astimezone(datetime_timezone.utc)
                except ValueError:
                    published = timezone.now()
                category = determine_category(f"{title} {description}")
                NewsArticle.objects.create(
                    title=title,
                    summary=description or "Latest agricultural update from Press Information Bureau.",
                    content=description,
                    url=link,
                    image=NEWS_IMAGES[category],
                    source=source,
                    category=category,
                    published_at=published,
                    is_trending=False,
                )
                inserted += 1
                if inserted >= 15:
                    break
        except (requests.RequestException, ET.ParseError, ValueError):
            continue
        if inserted >= 15:
            break
    if NewsArticle.objects.count() < 5:
        for article in _fallback_articles():
            if not NewsArticle.objects.filter(title=article["title"]).exists():
                NewsArticle.objects.create(**article)
                inserted += 1
    cache.set("news_sync_count", inserted, 600)
    return inserted


REGION_STATE_MAP = {
    "North India": ("Punjab", "Haryana", "Uttar Pradesh", "Himachal Pradesh", "Uttarakhand"),
    "South India": ("Karnataka", "Tamil Nadu", "Kerala", "Andhra Pradesh", "Telangana"),
    "East India": ("West Bengal", "Bihar", "Odisha", "Assam"),
    "West India": ("Maharashtra", "Gujarat", "Rajasthan"),
    "Central India": ("Madhya Pradesh", "Chhattisgarh"),
}


def _state_filter_q(state_value, include_null=False):
    if not state_value or state_value in {"All India", "Global"}:
        return Q()
    mapped_states = REGION_STATE_MAP.get(state_value)
    q = Q(state="All India")
    if include_null:
        q |= Q(state__isnull=True)
    if mapped_states:
        for st in mapped_states:
            q |= Q(state__icontains=st)
    else:
        q |= Q(state__icontains=state_value)
    return q


def _article_data(article, is_saved=False):
    return {**as_dict(article), "is_saved": is_saved}


def news_live(request):
    sync_news()
    query = NewsArticle.objects.order_by("-published_at")
    state = request.GET.get("state")
    crop = request.GET.get("crop")
    category = request.GET.get("category")
    search = request.GET.get("search")
    if state:
        query = query.filter(_state_filter_q(state, include_null=True))
    if crop:
        query = query.filter(crop__icontains=crop)
    if category:
        query = query.filter(category=category)
    if search:
        query = query.filter(Q(title__icontains=search) | Q(summary__icontains=search))
    count = query.count()
    page = max(1, int(request.GET.get("page", 1) or 1))
    per_page = 12
    rows = list(query[(page - 1) * per_page : page * per_page])
    user = optional_auth(request)
    saved = set(
        SavedArticle.objects.filter(user=user, article_id__in=[row.pk for row in rows]).values_list(
            "article_id", flat=True
        )
    ) if user else set()
    return response(
        {
            "status": "success",
            "data": {
                "current_page": page,
                "data": [_article_data(row, row.pk in saved) for row in rows],
                "first_page_url": f"{request.path}?page=1",
                "from": (page - 1) * per_page + 1 if rows else None,
                "last_page": max(1, (count + per_page - 1) // per_page),
                "last_page_url": f"{request.path}?page={max(1, (count + per_page - 1) // per_page)}",
                "links": [],
                "next_page_url": f"{request.path}?page={page + 1}" if page * per_page < count else None,
                "path": request.path,
                "per_page": per_page,
                "prev_page_url": f"{request.path}?page={page - 1}" if page > 1 else None,
                "to": min(page * per_page, count) if rows else None,
                "total": count,
            },
        }
    )


def news_trending(request):
    rows = NewsArticle.objects.filter(Q(is_trending=True) | Q(category="MSP")).order_by(
        "-published_at"
    )[:6]
    return response({"status": "success", "data": [as_dict(row) for row in rows]})


@auth_required
def news_location(request):
    user = request.farmer
    state = user.current_region or user.region or "Global"
    query = NewsArticle.objects.order_by("-published_at")
    crops = list(
        CropRecommendation.objects.filter(user_id=user.pk).values_list("crop_name", flat=True)
    )
    if state != "Global":
        query = query.filter(_state_filter_q(state, include_null=True))
    if crops:
        query = query | NewsArticle.objects.filter(crop__in=crops)
    rows = list(query.distinct()[:8])
    saved = set(
        SavedArticle.objects.filter(user=user, article_id__in=[row.pk for row in rows]).values_list(
            "article_id", flat=True
        )
    )
    return response(
        {
            "status": "success",
            "user_region": state,
            "user_crops": crops,
            "data": [_article_data(row, row.pk in saved) for row in rows],
        }
    )


@csrf_exempt
@auth_required
def article_save(request):
    data = json_data(request) or request.POST
    article_id = data.get("article_id")
    article = NewsArticle.objects.filter(pk=article_id).first()
    if not article:
        return validation_error({"article_id": ["The selected article does not exist."]})
    saved = SavedArticle.objects.filter(user=request.farmer, article=article).first()
    if saved:
        saved.delete()
        return response(
            {"status": "success", "is_saved": False, "message": "Article removed from bookmarks."}
        )
    SavedArticle.objects.create(user=request.farmer, article=article)
    return response(
        {"status": "success", "is_saved": True, "message": "Article saved successfully!"}
    )


@auth_required
def articles_saved(request):
    saved = SavedArticle.objects.filter(user=request.farmer).select_related("article").order_by(
        "-created_at"
    )
    return response(
        {
            "status": "success",
            "data": [_article_data(item.article, True) for item in saved],
        }
    )


@csrf_exempt
def news_summary(request, article_id):
    article = NewsArticle.objects.filter(pk=article_id).first()
    if not article:
        return response({"message": "Not found."}, 404)
    data = json_data(request) or request.POST
    language = data.get("language", "English")
    if language not in {"English", "Hindi", "Punjabi", "Bengali", "Tamil"}:
        language = "English"
    prompt = (
        "As an agricultural advisor, read this news article details:\n"
        f"Title: {article.title}\nDetails: {article.content}\n\nTask:\n"
        "1. Provide a short 3-bullet-point summary written in extremely simple, farmer-friendly terms.\n"
        "2. Add a 'Farmer Action Advice' section in 1-2 sentences explaining what the farmer should do.\n"
        f"3. Translate the entire output (including labels) into {language}.\n\n"
        "Format your output cleanly in Markdown."
    )
    ai = generate_content(prompt)
    if not ai or "AI Error:" in ai:
        ai = (
            "### AI Summary (English Fallback)\n• "
            f"{article.summary}\n\n### Farmer Action Advice\nStay updated with local agricultural departments regarding this development."
        )
    if language == "English" and not article.ai_summary:
        article.ai_summary = ai
        article.save(update_fields=["ai_summary", "updated_at"])
    return response(
        {"status": "success", "article_id": article.pk, "language": language, "ai_summary": ai}
    )


def schemes_all(request):
    query = GovernmentScheme.objects.order_by("name")
    state, category, search = (
        request.GET.get("state"),
        request.GET.get("category"),
        request.GET.get("search"),
    )
    if state:
        query = query.filter(_state_filter_q(state))
    if category:
        query = query.filter(category=category)
    if search:
        query = query.filter(Q(name__icontains=search) | Q(description__icontains=search))
    return response({"status": "success", "data": [as_dict(row) for row in query]})


def schemes_state(request, state):
    rows = GovernmentScheme.objects.filter(
        Q(state__icontains=state) | Q(state="All India")
    ).order_by("name")
    return response({"status": "success", "state": state, "data": [as_dict(row) for row in rows]})


@csrf_exempt
def scheme_explain(request, scheme_id):
    scheme = GovernmentScheme.objects.filter(pk=scheme_id).first()
    if not scheme:
        return response({"message": "Not found."}, 404)
    data = json_data(request) or request.POST
    language = data.get("language", "English")
    if language not in {"English", "Hindi", "Punjabi", "Bengali", "Tamil"}:
        language = "English"
    user = optional_auth(request)
    context = (
        f"The user is from region '{user.region}' and grows crop preferences like Wheat/Rice."
        if user
        else ""
    )
    prompt = (
        "As an agricultural counselor, explain this government scheme to a farmer in simple terms:\n"
        f"Scheme Name: {scheme.name}\nDescription: {scheme.description}\n"
        f"Eligibility details: {scheme.eligibility}\nBenefits details: {scheme.benefits}\n"
        f"Apply Link: {scheme.apply_link}\n\nContext: {context}\nTask:\n"
        "1. Explain in 3 simple steps how the farmer can apply.\n"
        "2. Summarize eligibility in 2 bullet points.\n"
        f"3. Output the response in {language} language in clean, easy-to-read markdown format.\n"
    )
    ai = generate_content(prompt)
    if not ai or "AI Error:" in ai:
        ai = (
            f"### Scheme Explanation ({language} Fallback)\n\n**Benefits:**\n{scheme.benefits}"
            f"\n\n**How to apply:**\nVisit: [Apply Online]({scheme.apply_link}) or contact your local agriculture office."
        )
    return response(
        {"status": "success", "scheme_id": scheme.pk, "language": language, "explanation": ai}
    )


def government_alerts(request):
    user = optional_auth(request)
    state = request.GET.get("state")
    if not state and user:
        state = user.current_region or user.region
    query = GovernmentAlert.objects.order_by("-created_at")
    if state and state != "Global":
        query = query.filter(_state_filter_q(state))
    else:
        query = query.filter(state="All India")
    return response(
        {
            "status": "success",
            "state": state or "All India",
            "data": [as_dict(row) for row in query[:10]],
        }
    )
