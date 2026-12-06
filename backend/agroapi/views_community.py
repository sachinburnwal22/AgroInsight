import secrets

from django.db.models import Count, Q
from django.views.decorators.csrf import csrf_exempt

from .http import auth_required, json_data, response, user_data, validation_error
from .models import (
    Comment,
    Community,
    CommunityInvite,
    CommunityMembership,
    CommunityMessage,
    Farmer,
    Like,
    MarketSession,
    Post,
)
from .views_core import as_dict


def _member_data(user):
    return {
        "id": user.pk,
        "name": user.name,
        "region": user.region,
        "profile_image": user.profile_image,
    }


def _post_data(post):
    data = as_dict(post)
    data["user"] = user_data(post.user)
    data["likes"] = [as_dict(like) for like in post.likes.all()]
    data["comments"] = []
    for comment in post.comments.select_related("user").order_by("-created_at"):
        row = as_dict(comment)
        row["user"] = user_data(comment.user)
        data["comments"].append(row)
    return data


def _errors(data, specs):
    errors = {}
    for field, validator in specs.items():
        if field not in data or data[field] is None or data[field] == "":
            errors[field] = [f"The {field} field is required."]
        elif not validator(data[field]):
            errors[field] = [f"The {field} field is invalid."]
    return errors


@auth_required
def communities(request):
    items = list(Community.objects.annotate(member_count=Count("users")))
    result = []
    for community in items:
        row = as_dict(community)
        row["users_count"] = community.member_count
        row["is_member"] = CommunityMembership.objects.filter(
            user=request.farmer, community=community
        ).exists()
        score = (10 if community.region == request.farmer.region else 0) + (
            5 if row["is_member"] else 0
        )
        result.append((score, row))
    result.sort(key=lambda pair: pair[0], reverse=True)
    return response([item for _, item in result])


@csrf_exempt
def communities_api(request):
    if request.method == "GET":
        return communities(request)
    if request.method == "POST":
        return community_create(request)
    return response({"message": "Method not allowed."}, 405)


@auth_required
def community_detail(request, community_id):
    try:
        community = Community.objects.get(pk=community_id)
    except Community.DoesNotExist:
        return response({"message": "Not found."}, 404)
    data = as_dict(community)
    data["users"] = [_member_data(user) for user in community.users.all()]
    data["is_member"] = CommunityMembership.objects.filter(
        user=request.farmer, community=community
    ).exists()
    return response(data)


@csrf_exempt
@auth_required
def community_create(request):
    data = json_data(request) or request.POST
    errors = _errors(data, {"name": lambda value: isinstance(value, str) and len(value) <= 255,
                            "region": lambda value: isinstance(value, str) and len(value) <= 255})
    if "description" in data and data["description"] is not None and not isinstance(data["description"], str):
        errors["description"] = ["The description must be a string."]
    if errors:
        return validation_error(errors)
    community = Community.objects.create(
        name=data["name"], region=data["region"], description=data.get("description")
    )
    CommunityMembership.objects.get_or_create(user=request.farmer, community=community)
    return response(as_dict(community), 201)


@csrf_exempt
@auth_required
def community_join(request):
    data = json_data(request) or request.POST
    community_id = data.get("community_id")
    try:
        community = Community.objects.get(pk=community_id)
    except (Community.DoesNotExist, ValueError, TypeError):
        return validation_error({"community_id": ["The selected community does not exist."]})
    CommunityMembership.objects.get_or_create(user=request.farmer, community=community)
    return response({"message": "Joined community successfully."})


@csrf_exempt
@auth_required
def community_leave(request):
    data = json_data(request) or request.POST
    CommunityMembership.objects.filter(
        user=request.farmer, community_id=data.get("community_id")
    ).delete()
    return response({"message": "Left community successfully."})


@auth_required
def posts_list(request, community_id):
    posts = Post.objects.filter(community_id=community_id).select_related("user").order_by("-created_at")
    return response([_post_data(post) for post in posts])


@csrf_exempt
@auth_required
def posts_create(request):
    data = json_data(request) or request.POST
    errors = _errors(
        data,
        {
            "community_id": lambda value: Community.objects.filter(pk=value).exists(),
            "content": lambda value: isinstance(value, str),
        },
    )
    image = request.FILES.get("image")
    if image and (image.size > 5 * 1024 * 1024 or not image.content_type.startswith("image/")):
        errors["image"] = ["The image must be an image no larger than 5120 kilobytes."]
    if errors:
        return validation_error(errors)
    post = Post.objects.create(
        user=request.farmer, community_id=data["community_id"], content=data["content"]
    )
    if image:
        from pathlib import Path
        from django.conf import settings

        filename = f"posts/{secrets.token_hex(16)}_{Path(image.name).name}"
        destination = settings.MEDIA_ROOT / filename
        destination.parent.mkdir(parents=True, exist_ok=True)
        with destination.open("wb") as target:
            for chunk in image.chunks():
                target.write(chunk)
        post.image = f"/storage/{filename}"
        post.save(update_fields=["image", "updated_at"])
    post = Post.objects.select_related("user").get(pk=post.pk)
    return response(_post_data(post), 201)


@csrf_exempt
@auth_required
def posts_delete(request, post_id):
    try:
        post = Post.objects.get(pk=post_id)
    except Post.DoesNotExist:
        return response({"message": "Not found."}, 404)
    if post.user_id != request.farmer.pk:
        return response({"message": "Unauthorized"}, 403)
    post.delete()
    return response({"message": "Post deleted successfully"})


@csrf_exempt
def posts_item(request, item_id):
    if request.method == "GET":
        return posts_list(request, item_id)
    if request.method == "DELETE":
        return posts_delete(request, item_id)
    return response({"message": "Method not allowed."}, 405)


@csrf_exempt
@auth_required
def comments_create(request):
    data = json_data(request) or request.POST
    errors = _errors(data, {
        "post_id": lambda value: Post.objects.filter(pk=value).exists(),
        "content": lambda value: isinstance(value, str),
    })
    if errors:
        return validation_error(errors)
    comment = Comment.objects.create(
        user=request.farmer, post_id=data["post_id"], content=data["content"]
    )
    row = as_dict(comment)
    row["user"] = user_data(request.farmer)
    return response(row, 201)


@csrf_exempt
@auth_required
def comments_delete(request, comment_id):
    try:
        comment = Comment.objects.get(pk=comment_id)
    except Comment.DoesNotExist:
        return response({"message": "Not found."}, 404)
    if comment.user_id != request.farmer.pk:
        return response({"message": "Unauthorized"}, 403)
    comment.delete()
    return response({"message": "Comment deleted successfully"})


@csrf_exempt
@auth_required
def like_toggle(request, post_id):
    like = Like.objects.filter(user=request.farmer, post_id=post_id).first()
    if like:
        like.delete()
        return response({"message": "Unliked", "liked": False})
    if not Post.objects.filter(pk=post_id).exists():
        return response({"message": "Not found."}, 404)
    Like.objects.create(user=request.farmer, post_id=post_id)
    return response({"message": "Liked", "liked": True})


@auth_required
def chat_list(request, community_id):
    if not Community.objects.filter(pk=community_id).exists():
        return response({"message": "Community not found."}, 404)
    messages = CommunityMessage.objects.filter(community_id=community_id).select_related("user").order_by("-created_at")[:50]
    return response(
        [{**as_dict(item), "user": user_data(item.user)} for item in reversed(list(messages))]
    )


@csrf_exempt
@auth_required
def chat_create(request, community_id):
    if not Community.objects.filter(pk=community_id).exists():
        return response({"message": "Community not found."}, 404)
    data = json_data(request) or request.POST
    content = data.get("content")
    if not isinstance(content, str) or not content.strip():
        return validation_error({"content": ["The content field is required."]})
    message = CommunityMessage.objects.create(
        community_id=community_id, user=request.farmer, content=content.strip()
    )
    return response({**as_dict(message), "user": user_data(request.farmer)}, 201)


@csrf_exempt
def chat_api(request, community_id):
    if request.method == "GET":
        return chat_list(request, community_id)
    if request.method == "POST":
        return chat_create(request, community_id)
    return response({"message": "Method not allowed."}, 405)


@csrf_exempt
@auth_required
def invite_send(request):
    data = json_data(request) or request.POST
    try:
        receiver = Farmer.objects.get(pk=data.get("receiver_id"))
    except (Farmer.DoesNotExist, ValueError, TypeError):
        return validation_error({"receiver_id": ["The selected receiver does not exist."]})
    if receiver.pk == request.farmer.pk:
        return response({"status": "error", "message": "You cannot invite yourself to explore the market."}, 400)
    invite = CommunityInvite.objects.filter(
        sender=request.farmer, receiver=receiver, status="pending"
    ).first()
    if invite:
        return response({"status": "success", "message": "Invitation already pending.", "invite": as_dict(invite)})
    invite = CommunityInvite.objects.create(sender=request.farmer, receiver=receiver)
    row = as_dict(invite)
    row["sender"] = user_data(request.farmer)
    row["receiver"] = user_data(receiver)
    return response({"status": "success", "message": "Invitation sent successfully.", "invite": row})


@csrf_exempt
@auth_required
def invite_respond(request):
    data = json_data(request) or request.POST
    try:
        invite = CommunityInvite.objects.get(pk=data.get("invite_id"))
    except (CommunityInvite.DoesNotExist, ValueError, TypeError):
        return validation_error({"invite_id": ["The selected invite does not exist."]})
    choice = data.get("response")
    if choice not in ("accepted", "rejected"):
        return validation_error({"response": ["The response must be accepted or rejected."]})
    if invite.receiver_id != request.farmer.pk:
        return response({"status": "error", "message": "Unauthorized response to this invitation."}, 403)
    if invite.status != "pending":
        return response({"status": "error", "message": "This invitation has already been processed."}, 400)
    invite.status = choice
    invite.save(update_fields=["status", "updated_at"])
    payload = {"status": "success", "message": f"Invitation {choice}." , "invite": as_dict(invite)}
    if choice == "accepted":
        MarketSession.objects.filter(active=True).filter(
            Q(host_id__in=[invite.sender_id, invite.receiver_id])
            | Q(guest_id__in=[invite.sender_id, invite.receiver_id])
        ).update(active=False, status="ended")
        session = MarketSession.objects.create(
            room_id=f"room_{secrets.token_urlsafe(9)}",
            host_id=invite.sender_id,
            guest_id=invite.receiver_id,
            status="active",
            active=True,
        )
        payload["message"] = "Invitation accepted. Session created."
        payload["session"] = as_dict(session)
    return response(payload)


@auth_required
def invite_notifications(request):
    invites = CommunityInvite.objects.filter(
        receiver=request.farmer, status="pending"
    ).select_related("sender").order_by("-created_at")
    return response({
        "status": "success",
        "data": [{**as_dict(invite), "sender": user_data(invite.sender)} for invite in invites],
    })


@csrf_exempt
@auth_required
def session_end(request):
    data = json_data(request) or request.POST
    room_id = data.get("room_id")
    session = MarketSession.objects.filter(room_id=room_id).first()
    if not session:
        return response({"status": "error", "message": "Session not found."}, 404)
    session.active = False
    session.status = "ended"
    session.save(update_fields=["active", "status", "updated_at"])
    return response({"status": "success", "message": "Session ended successfully."})
