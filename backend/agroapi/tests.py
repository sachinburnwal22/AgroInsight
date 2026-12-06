import json
from datetime import datetime, timezone
from unittest.mock import Mock, patch

from django.test import TestCase, override_settings
import requests

from .models import (
    Crop,
    CroppingPattern,
    Farmer,
    GovernmentScheme,
    Irrigation,
    LandHolding,
    NewsArticle,
    Region,
    Shop,
    Product,
    Community,
)


class ApiCompatibilityTests(TestCase):
    @override_settings(GEMINI_API_KEY="test-key", GEMINI_MODEL="gemini-3.5-flash")
    @patch("agroapi.services.time.sleep")
    @patch("agroapi.services.requests.post")
    def test_gemini_retries_once_after_temporary_service_unavailable(
        self, post_mock, _sleep_mock
    ):
        busy_response = Mock(status_code=503, ok=False)
        busy_response.json.return_value = {"error": {"message": "temporarily busy"}}
        success_response = Mock(status_code=200, ok=True)
        success_response.json.return_value = {
            "candidates": [{"content": {"parts": [{"text": "advice"}]}}]
        }
        post_mock.side_effect = [busy_response, success_response]

        from .services import generate_content

        self.assertEqual(generate_content("test prompt"), "advice")
        self.assertEqual(post_mock.call_count, 2)

    def test_api_health_route(self):
        response = self.client.get("/api/test")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["status"], "success")
        self.assertEqual(response["Access-Control-Allow-Origin"], "*")

    def test_register_validation_and_response_contract(self):
        result = self.client.post(
            "/api/register",
            data=json.dumps(
                {
                    "name": "New Farmer",
                    "email": "new@example.test",
                    "password": "secure-password",
                    "password_confirmation": "secure-password",
                    "region": "North India",
                }
            ),
            content_type="application/json",
        )
        self.assertEqual(result.status_code, 201)
        self.assertEqual(
            set(result.json()),
            {"user", "token", "message"},
        )
        self.assertNotIn("password", result.json()["user"])

    def test_protected_route_rejects_missing_bearer_token(self):
        result = self.client.get("/api/user")
        self.assertEqual(result.status_code, 401)

    def test_protected_routes_accept_issued_bearer_token(self):
        user = Farmer.objects.create(
            name="Bearer Farmer",
            email="bearer@example.test",
            password="not-a-password-hash",
            region="North India",
        )
        from .views_core import create_token

        token = create_token(user)
        result = self.client.get(
            "/api/user", HTTP_AUTHORIZATION=f"Bearer {token}"
        )
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["user"]["email"], user.email)
        self.assertEqual(result.json()["user"]["posts_count"], 0)

    def test_registration_token_can_be_used_for_login_and_logout(self):
        body = {
            "name": "New Farmer",
            "email": "new@example.test",
            "password": "secure-password",
            "password_confirmation": "secure-password",
            "region": "North India",
        }
        created = self.client.post(
            "/api/register", data=json.dumps(body), content_type="application/json"
        )
        self.assertEqual(created.status_code, 201)
        login = self.client.post(
            "/api/login",
            data=json.dumps({"email": body["email"], "password": body["password"]}),
            content_type="application/json",
        )
        self.assertEqual(login.status_code, 200)
        token = created.json()["token"]
        result = self.client.post(
            "/api/logout", HTTP_AUTHORIZATION=f"Bearer {token}"
        )
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["message"], "Logged out successfully")

    def test_regions_and_analytics_keep_data_wrappers(self):
        region = Region.objects.create(
            name="Test Region",
            state="Test State",
            soil_type="Loamy",
            climate="Semi-arid",
            rainfall_range="500-900",
            health_score=82,
        )
        LandHolding.objects.create(region=region, avg_land_size=2.5, small_farmers_pct=60)
        irrigation = Irrigation.objects.create(
            region=region, type="Drip", coverage_percentage=40
        )
        crop = Crop.objects.create(name="Millet", water_requirement=2.0)
        CroppingPattern.objects.create(region=region, crop=crop, area_percentage=60)

        regions = self.client.get("/api/regions")
        analytics = self.client.get("/api/analytics")
        self.assertEqual(regions.status_code, 200)
        self.assertEqual(regions.json()["data"][0]["irrigations"][0]["id"], irrigation.pk)
        self.assertEqual(
            analytics.json()["data"]["summary"]["most_common_crop"]["name"], "Millet"
        )
        self.assertEqual(analytics.json()["data"]["irrigation_summary"][0]["type"], "Drip")

    def test_community_routes_enforce_auth_and_keep_frontend_paths(self):
        result = self.client.post(
            "/api/communities",
            data=json.dumps({"name": "Soil health", "region": "North India"}),
            content_type="application/json",
        )
        self.assertEqual(result.status_code, 401)

    def test_community_creation_and_feed_keep_existing_paths(self):
        user = Farmer.objects.create(
            name="Member",
            email="member@example.test",
            password="unused",
            region="North India",
        )
        from .views_core import create_token

        token = create_token(user)
        headers = {"HTTP_AUTHORIZATION": f"Bearer {token}"}
        created = self.client.post(
            "/api/communities",
            data=json.dumps({"name": "Farmers", "region": "North India"}),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(created.status_code, 201)
        community_id = created.json()["id"]
        listing = self.client.get("/api/communities", **headers)
        self.assertTrue(listing.json()[0]["is_member"])
        post = self.client.post(
            "/api/posts",
            data=json.dumps({"community_id": community_id, "content": "Good harvest"}),
            content_type="application/json",
            **headers,
        )
        self.assertEqual(post.status_code, 201)
        feed = self.client.get(f"/api/posts/{community_id}", **headers)
        self.assertEqual(feed.json()[0]["content"], "Good harvest")

    def test_news_summary_uses_fallback_when_ai_is_unavailable(self):
        article = NewsArticle.objects.create(
            title="Monsoon update",
            summary="Rainfall may be normal.",
            content="The monsoon forecast is normal.",
            source="Test",
            category="Weather",
            published_at=datetime(2026, 1, 1, tzinfo=timezone.utc),
        )
        with patch("agroapi.views_intel.generate_content", return_value="AI Error: unavailable"):
            result = self.client.post(
                f"/api/news/{article.pk}/ai-summary",
                data=json.dumps({"language": "Hindi"}),
                content_type="application/json",
            )
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["language"], "Hindi")
        self.assertIn("Rainfall may be normal.", result.json()["ai_summary"])

    def test_scheme_filters_and_market_inventory(self):
        GovernmentScheme.objects.create(
            name="National Support",
            description="For farmers",
            eligibility="Small farmers",
            benefits="Support",
            apply_link="https://example.test",
            state="All India",
            category="subsidy",
        )
        shop = Shop.objects.create(
            name="Farm Store", category="inputs", position_x=1, position_z=2
        )
        product = Product.objects.create(
            shop=shop, name="Seeds", price="12.50", stock=10
        )
        schemes = self.client.get("/api/schemes/all?state=Punjab")
        products = self.client.get(f"/api/shops/{shop.pk}/products")
        self.assertEqual(schemes.status_code, 200)
        self.assertEqual(schemes.json()["data"][0]["name"], "National Support")
        self.assertEqual(products.json()["data"][0]["id"], product.pk)

    @patch(
        "agroapi.views_external.generate_content",
        return_value=json.dumps(
            [
                {
                    "crop_name": "Rice",
                    "suitability_percentage": 84,
                    "yield": "2-3 tons/ha (estimate)",
                    "season": "Kharif",
                    "reason": "Warm conditions and the observed rainfall probability support this estimate.",
                    "emoji": "🌾",
                },
                {
                    "crop_name": "Jute",
                    "suitability_percentage": 78,
                    "yield": "1-2 tons/ha (estimate)",
                    "season": "Kharif",
                    "reason": "The selected soil and current humid conditions may suit jute.",
                    "emoji": "🌱",
                },
                {
                    "crop_name": "Maize",
                    "suitability_percentage": 70,
                    "yield": "2-4 tons/ha (estimate)",
                    "season": "Kharif",
                    "reason": "Current temperature and soil inputs support this approximate fit.",
                    "emoji": "🌽",
                },
            ]
        ),
    )
    def test_crop_recommendations_use_fresh_weather_and_farm_inputs(self, generate_content_mock):
        result = self.client.get(
            "/api/crop/recommendations",
            {
                "latitude": "22.57",
                "longitude": "88.36",
                "soil_type": "Sandy",
                "region": "Bengal",
                "temp": "24.4",
                "humidity": "66",
                "wind_speed": "6.4",
                "rain_chance": "70",
                "precipitation": "0.2",
            },
        )

        self.assertEqual(result.status_code, 200)
        payload = result.json()
        self.assertEqual(payload["status"], "success")
        self.assertEqual(len(payload["data"]), 3)
        self.assertEqual(payload["weather"]["region"], "Bengal")
        self.assertEqual(payload["weather"]["soil_type"], "Sandy")
        self.assertEqual(payload["weather"]["temp"], 24.4)
        self.assertIn("Region: Bengal", generate_content_mock.call_args.args[0])
        self.assertIn("Soil type selected by farmer: Sandy", generate_content_mock.call_args.args[0])
        self.assertIn("temperature 24.4°C", generate_content_mock.call_args.args[0])
        self.assertIn("rain probability 70.0%", generate_content_mock.call_args.args[0])
        self.assertIn("observed_at", payload["weather"])
        self.assertIn("generated_at", payload)

    @patch("agroapi.views_external.generate_content", return_value="AI Error: unavailable")
    def test_crop_recommendations_report_ai_unavailability_instead_of_demo_crops(
        self, _generate_content_mock
    ):
        result = self.client.get(
            "/api/crop/recommendations",
            {
                "latitude": "22.57",
                "longitude": "88.36",
                "soil_type": "Sandy",
                "region": "Bengal",
                "temp": "24.4",
                "humidity": "66",
                "wind_speed": "6.4",
                "rain_chance": "70",
                "precipitation": "0.2",
            },
        )

        self.assertEqual(result.status_code, 503)
        self.assertEqual(result.json()["status"], "error")

    def test_crop_recommendations_require_a_weather_snapshot(self):
        result = self.client.get(
            "/api/crop/recommendations",
            {"latitude": "22.57", "longitude": "88.36", "soil_type": "Sandy", "region": "Bengal"},
        )

        self.assertEqual(result.status_code, 422)
        self.assertIn("temp", result.json()["errors"])
        self.assertIn("rain_chance", result.json()["errors"])

    @patch("agroapi.views_external.generate_content", return_value='[{"crop_name":"Rice"}]')
    def test_crop_recommendations_reject_incomplete_ai_output(self, _generate_content_mock):
        result = self.client.get(
            "/api/crop/recommendations",
            {
                "latitude": "22.57",
                "longitude": "88.36",
                "soil_type": "Sandy",
                "region": "Bengal",
                "temp": "24.4",
                "humidity": "66",
                "wind_speed": "6.4",
                "rain_chance": "70",
                "precipitation": "0.2",
            },
        )

        self.assertEqual(result.status_code, 502)
        self.assertEqual(result.json()["status"], "error")

    @patch("agroapi.views_external.requests.get")
    def test_live_weather_aligns_measurements_to_current_observation_time(self, get_mock):
        upstream = Mock()
        upstream.json.return_value = {
            "current_weather": {
                "time": "2025-01-01T12:15",
                "temperature": 24.4,
                "windspeed": 6.4,
            },
            "hourly": {
                "time": ["2025-01-01T11:00", "2025-01-01T12:00"],
                "relative_humidity_2m": [52, 66],
                "precipitation_probability": [10, 70],
                "precipitation": [0.0, 0.2],
            },
        }
        get_mock.return_value = upstream

        result = self.client.get(
            "/api/weather/live", {"latitude": "22.57", "longitude": "88.36"}
        )

        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["status"], "success")
        self.assertEqual(result.json()["humidity"], 66)
        self.assertEqual(result.json()["rain_chance"], 70)
        self.assertEqual(result.json()["precipitation"], 0.2)

    def test_live_weather_rejects_invalid_coordinates(self):
        result = self.client.get("/api/weather/live", {"latitude": "91", "longitude": "0"})

        self.assertEqual(result.status_code, 422)
        self.assertIn("location", result.json()["errors"])

    @patch("agroapi.views_intel.requests.get", side_effect=requests.ConnectionError("offline"))
    @patch("agroapi.views_external.requests.get", side_effect=requests.ConnectionError("offline"))
    @patch.dict("os.environ", {"RAZORPAY_KEY_ID": "", "RAZORPAY_KEY_SECRET": ""})
    @patch("agroapi.views_intel.generate_content", return_value="AI Error: unavailable")
    @patch("agroapi.views_external.generate_content", return_value="AI Error: unavailable")
    @patch("agroapi.views_market.generate_content", return_value="AI Error: unavailable")
    @patch("agroapi.views_core.generate_content", return_value="AI Error: unavailable")
    def test_api_feature_groups_respond_without_external_services(self, *_mocks):
        user = Farmer.objects.create(
            name="API Farmer",
            email="api-farmer@example.test",
            password="unused",
            region="North India",
        )
        from .views_core import create_token

        token = create_token(user)
        auth = {"HTTP_AUTHORIZATION": f"Bearer {token}"}
        updated = self.client.post(
            "/api/user/update",
            data=json.dumps({"name": "Updated Farmer", "region": "South India"}),
            content_type="application/json",
            **auth,
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["user"]["name"], "Updated Farmer")
        receiver = Farmer.objects.create(
            name="Receiver",
            email="receiver@example.test",
            password="unused",
            region="North India",
        )
        region = Region.objects.create(
            name="API Region",
            state="North India",
            soil_type="Loamy",
            climate="Temperate",
            rainfall_range="500-900",
            health_score=80,
        )
        crop = Crop.objects.create(name="Wheat", water_requirement=500)
        CroppingPattern.objects.create(region=region, crop=crop, area_percentage=70)
        shop = Shop.objects.create(
            name="API Shop", category="inputs", position_x=1, position_z=2
        )
        product = Product.objects.create(
            shop=shop, name="Urea Fertilizer", price="20.00", stock=10
        )
        scheme = GovernmentScheme.objects.create(
            name="API Scheme",
            description="Description",
            eligibility="Eligibility",
            benefits="Benefits",
            apply_link="https://example.test",
            state="All India",
            category="subsidy",
        )

        self.assertEqual(self.client.get("/api/regions").status_code, 200)
        self.assertEqual(self.client.get(f"/api/regions/{region.pk}").status_code, 200)
        self.assertEqual(self.client.get("/api/crops").status_code, 200)
        self.assertEqual(self.client.get("/api/analytics").status_code, 200)
        self.assertEqual(self.client.get("/api/dashboard").status_code, 200)

        post_json = lambda path, data, **headers: self.client.post(
            path, data=json.dumps(data), content_type="application/json", **headers
        )
        for path, data in (
            ("/api/irrigation/start", {"region": "North India", "irrigation": 20, "crop": "Wheat"}),
            ("/api/spraying/schedule", {"crop": "Wheat", "date": "2026-01-15"}),
            ("/api/soil/analyze", {"ph": 6.5}),
            ("/api/weather/view", {"region": "Punjab"}),
            ("/api/report/generate", {"region": "Punjab", "report_type": "General"}),
            ("/api/alerts", {"irrigation_threshold": 20, "temperature_threshold": 40}),
        ):
            self.assertLess(post_json(path, data).status_code, 500, path)

        community = post_json(
            "/api/communities", {"name": "API Community", "region": "North India"}, **auth
        ).json()
        community_id = community["id"]
        self.assertEqual(self.client.get("/api/communities", **auth).status_code, 200)
        self.assertEqual(self.client.get(f"/api/communities/{community_id}", **auth).status_code, 200)
        self.assertEqual(self.client.post("/api/community/join", {"community_id": community_id}, **auth).status_code, 200)
        self.assertEqual(self.client.post("/api/community/leave", {"community_id": community_id}, **auth).status_code, 200)
        self.assertEqual(
            post_json(f"/api/community/{community_id}/chat", {"content": "Hello"}, **auth).status_code,
            201,
        )
        self.assertEqual(self.client.get(f"/api/community/{community_id}/chat", **auth).status_code, 200)
        post = post_json(
            "/api/posts", {"community_id": community_id, "content": "Post"}, **auth
        ).json()
        self.assertEqual(self.client.get(f"/api/posts/{community_id}", **auth).status_code, 200)
        comment = post_json(
            "/api/comments", {"post_id": post["id"], "content": "Comment"}, **auth
        ).json()
        self.assertEqual(self.client.post(f"/api/posts/{post['id']}/like", **auth).status_code, 200)
        self.assertEqual(self.client.delete(f"/api/comments/{comment['id']}", **auth).status_code, 200)
        self.assertEqual(self.client.delete(f"/api/posts/{post['id']}", **auth).status_code, 200)
        self.assertEqual(post_json("/api/ai/suggest", {"content": "Need advice"}, **auth).status_code, 200)
        self.assertEqual(post_json("/api/market/recommendations", {}, **auth).status_code, 200)

        invite = post_json("/api/invite/send", {"receiver_id": receiver.pk}, **auth).json()["invite"]
        receiver_token = create_token(receiver)
        receiver_auth = {"HTTP_AUTHORIZATION": f"Bearer {receiver_token}"}
        self.assertEqual(self.client.get("/api/notifications", **receiver_auth).status_code, 200)
        accepted = post_json(
            "/api/invite/respond",
            {"invite_id": invite["id"], "response": "accepted"},
            **receiver_auth,
        ).json()
        room_id = accepted["session"]["room_id"]
        self.assertEqual(post_json("/api/session/end", {"room_id": room_id}, **auth).status_code, 200)
        self.assertEqual(
            post_json(
                "/api/location/update",
                {"latitude": 18.5, "longitude": 73.8, "current_region": "Pune"},
                **auth,
            ).status_code,
            200,
        )
        self.assertEqual(post_json("/api/location/update", {"latitude": 18, "longitude": 73}).status_code, 200)

        self.assertEqual(self.client.get("/api/shops").status_code, 200)
        self.assertEqual(self.client.get(f"/api/shops/{shop.pk}/products").status_code, 200)
        cart_item = post_json(
            "/api/cart/add", {"product_id": product.pk, "quantity": 2}, **auth
        ).json()["data"]
        self.assertEqual(self.client.get("/api/cart", **auth).status_code, 200)
        order = post_json("/api/payment/create-order", {}, **auth).json()
        self.assertTrue(order["is_mock"])
        self.assertEqual(
            post_json(
                "/api/payment/verify",
                {
                    "razorpay_order_id": order["razorpay_order_id"],
                    "razorpay_payment_id": "pay_mock",
                    "is_mock": True,
                },
                **auth,
            ).status_code,
            200,
        )
        self.assertEqual(self.client.delete(f"/api/cart/remove/{cart_item['id']}", **auth).status_code, 404)
        cart_item = post_json(
            "/api/cart/add", {"product_id": product.pk, "quantity": 1}, **auth
        ).json()["data"]
        self.assertEqual(
            self.client.delete(f"/api/cart/remove/{cart_item['id']}", **auth).status_code,
            200,
        )

        article = NewsArticle.objects.create(
            title="API News",
            summary="Summary",
            content="Article content",
            source="Test",
            category="Crops",
            published_at=datetime(2026, 1, 1, tzinfo=timezone.utc),
        )
        self.assertEqual(self.client.get("/api/news/live").status_code, 200)
        self.assertEqual(self.client.get("/api/news/trending").status_code, 200)
        self.assertEqual(self.client.get("/api/news/location-based", **auth).status_code, 200)
        self.assertEqual(post_json("/api/articles/save", {"article_id": article.pk}, **auth).status_code, 200)
        self.assertEqual(self.client.get("/api/articles/saved", **auth).status_code, 200)
        self.assertEqual(post_json(f"/api/news/{article.pk}/ai-summary", {}).status_code, 200)
        self.assertEqual(self.client.get("/api/schemes/all").status_code, 200)
        self.assertEqual(self.client.get("/api/schemes/state/Punjab").status_code, 200)
        self.assertEqual(post_json(f"/api/schemes/{scheme.pk}/explain", {}).status_code, 200)
        self.assertEqual(self.client.get("/api/alerts/government").status_code, 200)
        self.assertEqual(self.client.get("/api/weather/live").status_code, 200)
        self.assertLess(self.client.get("/api/weather/alerts?simulate=flood").status_code, 500)
        crop_params = {
            "latitude": 18.5,
            "longitude": 73.8,
            "soil_type": "Loamy",
            "region": "Maharashtra",
            "temp": 28,
            "humidity": 60,
            "wind_speed": 10,
            "rain_chance": 20,
            "precipitation": 0,
        }
        self.assertEqual(
            self.client.get("/api/crop/recommendations", crop_params, **auth).status_code,
            503,
        )
        self.assertEqual(
            self.client.get("/api/product/recommendations?crops=Wheat", **auth).status_code,
            503,
        )
