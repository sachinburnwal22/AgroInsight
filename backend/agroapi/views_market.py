import hashlib
import hmac
import os
import secrets
import time

import requests
from django.db import transaction
from django.views.decorators.csrf import csrf_exempt

from .http import auth_required, json_data, response, validation_error
from .models import Cart, Order, Product, Shop
from .services import generate_content
from .views_core import as_dict


def shops_list(request):
    return response({"status": "success", "data": [as_dict(shop) for shop in Shop.objects.all()]})


def shop_products(request, shop_id):
    shop = Shop.objects.filter(pk=shop_id).first()
    if not shop:
        return response({"status": "error", "message": "Shop not found"}, 404)
    return response(
        {"status": "success", "data": [as_dict(product) for product in shop.products.all()]}
    )


@auth_required
def cart_list(request):
    items = Cart.objects.filter(user=request.farmer).select_related("product")
    return response(
        {
            "status": "success",
            "data": [{**as_dict(item), "product": as_dict(item.product)} for item in items],
        }
    )


@csrf_exempt
@auth_required
def cart_add(request):
    data = json_data(request) or request.POST
    try:
        product = Product.objects.get(pk=data.get("product_id"))
    except (Product.DoesNotExist, ValueError, TypeError):
        return validation_error({"product_id": ["The selected product does not exist."]})
    try:
        quantity = int(data.get("quantity", 1))
        if quantity < 1:
            raise ValueError
    except (ValueError, TypeError):
        return validation_error({"quantity": ["The quantity must be an integer of at least 1."]})
    if product.stock < quantity:
        return response(
            {"status": "error", "message": "Requested quantity exceeds available stock"}, 400
        )
    item = Cart.objects.filter(user=request.farmer, product=product).first()
    if item:
        if product.stock < item.quantity + quantity:
            return response(
                {
                    "status": "error",
                    "message": "Cannot add more. Total quantity exceeds available stock.",
                },
                400,
            )
        item.quantity += quantity
        item.save(update_fields=["quantity", "updated_at"])
    else:
        item = Cart.objects.create(user=request.farmer, product=product, quantity=quantity)
    return response(
        {
            "status": "success",
            "message": "Product added to cart",
            "data": {**as_dict(item), "product": as_dict(product)},
        }
    )


@csrf_exempt
@auth_required
def cart_remove(request, cart_id):
    item = Cart.objects.filter(pk=cart_id, user=request.farmer).first()
    if not item:
        return response({"status": "error", "message": "Cart item not found"}, 404)
    item.delete()
    return response({"status": "success", "message": "Item removed from cart"})


@csrf_exempt
@auth_required
def payment_create_order(request):
    items = list(Cart.objects.filter(user=request.farmer).select_related("product"))
    if not items:
        return response({"status": "error", "message": "Cart is empty"}, 400)
    amount = 0
    for item in items:
        if item.product.stock < item.quantity:
            return response(
                {
                    "status": "error",
                    "message": f"Insufficient stock for product: {item.product.name}",
                },
                400,
            )
        amount += item.product.price * item.quantity
    amount_paise = int(amount * 100)
    key_id, key_secret = os.environ.get("RAZORPAY_KEY_ID", ""), os.environ.get(
        "RAZORPAY_KEY_SECRET", ""
    )
    if not key_id or not key_secret or "placeholder" in key_id or "dummy" in key_id:
        return response(
            {
                "status": "success",
                "is_mock": True,
                "razorpay_order_id": f"order_mock_{secrets.token_urlsafe(11)}",
                "amount": amount,
                "amount_paise": amount_paise,
                "key_id": "rzp_test_mockKeyId",
            }
        )
    try:
        result = requests.post(
            "https://api.razorpay.com/v1/orders",
            auth=(key_id, key_secret),
            json={
                "amount": amount_paise,
                "currency": "INR",
                "receipt": f"receipt_{int(time.time())}_{request.farmer.pk}",
            },
            timeout=30,
        )
        if result.ok:
            return response(
                {
                    "status": "success",
                    "is_mock": False,
                    "razorpay_order_id": result.json()["id"],
                    "amount": amount,
                    "amount_paise": amount_paise,
                    "key_id": key_id,
                }
            )
        try:
            error_details = result.json()
        except ValueError:
            error_details = {"raw": result.text[:300]}
        return response(
            {
                "status": "error",
                "message": "Failed to create order with payment gateway",
                "details": error_details,
            },
            500,
        )
    except requests.RequestException:
        return response(
            {"status": "error", "message": "Payment gateway connection exception."}, 500
        )


@csrf_exempt
@auth_required
def payment_verify(request):
    data = json_data(request) or request.POST
    order_id, payment_id = data.get("razorpay_order_id"), data.get("razorpay_payment_id")
    if not isinstance(order_id, str) or not order_id:
        return validation_error({"razorpay_order_id": ["The field is required."]})
    if not isinstance(payment_id, str) or not payment_id:
        return validation_error({"razorpay_payment_id": ["The field is required."]})
    is_mock = data.get("is_mock", False)
    if not isinstance(is_mock, bool):
        return validation_error({"is_mock": ["The field must be true or false."]})
    signature = data.get("razorpay_signature")
    if not is_mock:
        key_secret = os.environ.get("RAZORPAY_KEY_SECRET", "")
        expected = hmac.new(
            key_secret.encode(), f"{order_id}|{payment_id}".encode(), hashlib.sha256
        ).hexdigest()
        if not hmac.compare_digest(expected, signature or ""):
            return response(
                {"status": "error", "message": "Payment signature verification failed"}, 400
            )

    with transaction.atomic():
        items = list(
            Cart.objects.filter(user=request.farmer).select_related("product").select_for_update()
        )
        if not items:
            return response({"status": "error", "message": "Checkout failed. Cart is empty."}, 400)
        amount = 0
        for item in items:
            product = Product.objects.select_for_update().get(pk=item.product_id)
            if product.stock < item.quantity:
                return response(
                    {
                        "status": "error",
                        "message": f"Insufficient stock for product: {product.name}",
                    },
                    400,
                )
            product.stock -= item.quantity
            product.save(update_fields=["stock", "updated_at"])
            amount += product.price * item.quantity
        order = Order.objects.create(
            user=request.farmer,
            total_amount=amount,
            payment_status="paid",
            razorpay_order_id=order_id,
            razorpay_payment_id=payment_id,
            razorpay_signature=signature,
        )
        Cart.objects.filter(user=request.farmer).delete()
    return response(
        {"status": "success", "message": "Order placed successfully", "data": as_dict(order)}
    )


@csrf_exempt
@auth_required
def ai_suggest(request):
    data = json_data(request) or request.POST
    content = data.get("content")
    if not isinstance(content, str) or not content:
        return validation_error({"content": ["The content field is required."]})
    prompt = (
        f'A farmer from {data.get("region") or "Unknown region"} says: "{content}". '
        "Give practical, concise advice in simple language to help this farmer. "
        "Do not use overly complex terminology."
    )
    return response({"suggestion": generate_content(prompt)})


@csrf_exempt
@auth_required
def market_recommendations(request):
    data = json_data(request) or request.POST
    crop, region = data.get("crop") or "Wheat", data.get("region") or "Central India"
    prompt = (
        f"As an agricultural AI expert, list the best 3 types of products (seeds, fertilizers, "
        f"or tools) for growing {crop} in {region} in India. Provide the output as a clean bulleted "
        "list where each bullet starts with the product type name in bold followed by a brief "
        "description. Make it concise and actionable."
    )
    return response({"recommendations": generate_content(prompt)})
