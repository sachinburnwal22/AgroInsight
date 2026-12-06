from django.db import models


class Farmer(models.Model):
    name = models.CharField(max_length=255)
    email = models.EmailField(unique=True)
    password = models.CharField(max_length=255)
    email_verified_at = models.DateTimeField(null=True, blank=True)
    remember_token = models.CharField(max_length=100, null=True, blank=True)
    region = models.CharField(max_length=255, null=True, blank=True)
    profile_image = models.CharField(max_length=255, null=True, blank=True)
    latitude = models.FloatField(null=True, blank=True)
    longitude = models.FloatField(null=True, blank=True)
    current_region = models.CharField(max_length=255, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "users"


class PersonalAccessToken(models.Model):
    tokenable_type = models.CharField(max_length=255, default="App\\Models\\User")
    tokenable_id = models.PositiveBigIntegerField(db_index=True)
    name = models.TextField()
    token = models.CharField(max_length=64, unique=True)
    abilities = models.TextField(null=True, blank=True)
    last_used_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "personal_access_tokens"


class Region(models.Model):
    name = models.CharField(max_length=255)
    state = models.CharField(max_length=255, null=True, blank=True)
    soil_type = models.CharField(max_length=255)
    climate = models.CharField(max_length=255)
    key = models.CharField(max_length=255, null=True, blank=True)
    rainfall_range = models.CharField(max_length=255)
    season = models.CharField(max_length=255, null=True, blank=True)
    health_score = models.FloatField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "regions"


class LandHolding(models.Model):
    region = models.OneToOneField(Region, on_delete=models.CASCADE, related_name="land_holding")
    avg_land_size = models.FloatField()
    small_farmers_pct = models.FloatField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "land_holdings"


class Irrigation(models.Model):
    region = models.ForeignKey(Region, on_delete=models.CASCADE, related_name="irrigations")
    type = models.CharField(max_length=255)
    coverage_percentage = models.FloatField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "irrigations"


class Crop(models.Model):
    name = models.CharField(max_length=255)
    water_requirement = models.FloatField(default=0)
    season = models.CharField(max_length=255, null=True, blank=True)
    why_grown = models.TextField(null=True, blank=True)
    ideal_soil = models.TextField(null=True, blank=True)
    market_demand = models.TextField(null=True, blank=True)
    government_support = models.TextField(null=True, blank=True)
    emoji = models.CharField(max_length=255, null=True, blank=True)
    expected_yield = models.CharField(max_length=255, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "crops"


class CroppingPattern(models.Model):
    region = models.ForeignKey(Region, on_delete=models.CASCADE, related_name="cropping_patterns")
    crop = models.ForeignKey(Crop, on_delete=models.CASCADE, related_name="cropping_patterns")
    area_percentage = models.FloatField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "cropping_patterns"


class Community(models.Model):
    name = models.CharField(max_length=255)
    region = models.CharField(max_length=255)
    description = models.TextField(null=True, blank=True)
    users = models.ManyToManyField(Farmer, through="CommunityMembership", related_name="communities")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "communities"


class CommunityMembership(models.Model):
    user = models.ForeignKey(Farmer, on_delete=models.CASCADE)
    community = models.ForeignKey(Community, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "community_user"
        unique_together = [("user", "community")]


class Post(models.Model):
    user = models.ForeignKey(Farmer, on_delete=models.CASCADE, related_name="posts")
    community = models.ForeignKey(Community, on_delete=models.CASCADE, related_name="posts")
    content = models.TextField()
    image = models.CharField(max_length=255, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "posts"


class Comment(models.Model):
    user = models.ForeignKey(Farmer, on_delete=models.CASCADE, related_name="comments")
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="comments")
    content = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "comments"


class Like(models.Model):
    user = models.ForeignKey(Farmer, on_delete=models.CASCADE, related_name="likes")
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name="likes")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "likes"
        unique_together = [("user", "post")]


class CommunityMessage(models.Model):
    community = models.ForeignKey(Community, on_delete=models.CASCADE, related_name="messages")
    user = models.ForeignKey(Farmer, on_delete=models.CASCADE)
    content = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "community_messages"


class CommunityInvite(models.Model):
    sender = models.ForeignKey(Farmer, on_delete=models.CASCADE, related_name="sent_invites")
    receiver = models.ForeignKey(Farmer, on_delete=models.CASCADE, related_name="received_invites")
    status = models.CharField(max_length=255, default="pending")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "community_invites"


class MarketSession(models.Model):
    room_id = models.CharField(max_length=255, unique=True)
    host = models.ForeignKey(Farmer, on_delete=models.CASCADE, related_name="hosted_market_sessions")
    guest = models.ForeignKey(Farmer, on_delete=models.CASCADE, related_name="joined_market_sessions")
    status = models.CharField(max_length=255, default="pending")
    active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "market_sessions"


class MarketMessage(models.Model):
    session = models.ForeignKey(MarketSession, on_delete=models.CASCADE, related_name="messages")
    sender = models.ForeignKey(Farmer, on_delete=models.CASCADE)
    message = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "market_messages"


class Shop(models.Model):
    name = models.CharField(max_length=255)
    category = models.CharField(max_length=255)
    description = models.TextField(null=True, blank=True)
    position_x = models.FloatField(default=0)
    position_z = models.FloatField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "shops"


class Product(models.Model):
    shop = models.ForeignKey(Shop, on_delete=models.CASCADE, related_name="products")
    name = models.CharField(max_length=255)
    description = models.TextField(null=True, blank=True)
    price = models.DecimalField(max_digits=10, decimal_places=2)
    stock = models.IntegerField(default=0)
    image = models.CharField(max_length=255, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "products"


class Cart(models.Model):
    user = models.ForeignKey(Farmer, on_delete=models.CASCADE, related_name="cart_items")
    product = models.ForeignKey(Product, on_delete=models.CASCADE)
    quantity = models.IntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "carts"


class Order(models.Model):
    user = models.ForeignKey(Farmer, on_delete=models.CASCADE, related_name="orders")
    total_amount = models.DecimalField(max_digits=10, decimal_places=2)
    payment_status = models.CharField(max_length=255, default="pending")
    razorpay_order_id = models.CharField(max_length=255)
    razorpay_payment_id = models.CharField(max_length=255, null=True, blank=True)
    razorpay_signature = models.CharField(max_length=255, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "orders"


class NewsArticle(models.Model):
    title = models.CharField(max_length=255)
    summary = models.TextField()
    ai_summary = models.TextField(null=True, blank=True)
    content = models.TextField(null=True, blank=True)
    url = models.CharField(max_length=255, null=True, blank=True)
    image = models.CharField(max_length=255, null=True, blank=True)
    source = models.CharField(max_length=255)
    category = models.CharField(max_length=255)
    published_at = models.DateTimeField()
    state = models.CharField(max_length=255, null=True, blank=True)
    crop = models.CharField(max_length=255, null=True, blank=True)
    is_trending = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "news_articles"


class SavedArticle(models.Model):
    user = models.ForeignKey(Farmer, on_delete=models.CASCADE)
    article = models.ForeignKey(NewsArticle, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "saved_articles"
        unique_together = [("user", "article")]


class GovernmentScheme(models.Model):
    name = models.CharField(max_length=255)
    description = models.TextField()
    eligibility = models.TextField()
    benefits = models.TextField()
    apply_link = models.CharField(max_length=255)
    state = models.CharField(max_length=255)
    category = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "government_schemes"


class GovernmentAlert(models.Model):
    title = models.CharField(max_length=255)
    message = models.TextField()
    type = models.CharField(max_length=255)
    state = models.CharField(max_length=255, null=True, blank=True)
    severity = models.CharField(max_length=255, default="info")
    deadline = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "government_alerts"


class CropRecommendation(models.Model):
    user_id = models.PositiveBigIntegerField(null=True, blank=True, db_index=True)
    crop_name = models.CharField(max_length=255)
    reason = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "crop_recommendations"


class WeatherAlert(models.Model):
    user_id = models.PositiveBigIntegerField(null=True, blank=True, db_index=True)
    alert_type = models.CharField(max_length=255)
    severity = models.CharField(max_length=255)
    message = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "weather_alerts"


class RecommendedProduct(models.Model):
    user_id = models.PositiveBigIntegerField(null=True, blank=True, db_index=True)
    product_name = models.CharField(max_length=255)
    shop_id = models.PositiveBigIntegerField(null=True, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "recommended_products"
