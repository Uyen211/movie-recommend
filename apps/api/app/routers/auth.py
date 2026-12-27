from __future__ import annotations

import httpx
from fastapi import APIRouter, HTTPException, Request, status
from pydantic import BaseModel, Field

from app.core.config import get_settings
from app.core.rate_limit import SlidingWindowRateLimiter

router = APIRouter(prefix="/api/auth", tags=["auth"])
_register_limiter = SlidingWindowRateLimiter(max_requests=10, window_seconds=60)


class RegisterRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=6, max_length=128)


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register_user(payload: RegisterRequest, request: Request):
    """
    Create a confirmed Supabase Auth user server-side via Admin API so users
    never hit Supabase Free Tier's 2-emails/hour SMTP confirmation rate limit.
    """
    client_ip = request.client.host if request.client else "unknown"
    _register_limiter.check(f"reg:{client_ip}")

    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_secret_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Dịch vụ xác thực chưa được cấu hình đầy đủ.",
        )

    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email không hợp lệ.")

    url = f"{settings.supabase_url.rstrip('/')}/auth/v1/admin/users"
    headers = {
        "apikey": settings.supabase_secret_key,
        "Authorization": f"Bearer {settings.supabase_secret_key}",
        "Content-Type": "application/json",
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                url,
                headers=headers,
                json={"email": email, "password": payload.password, "email_confirm": True},
            )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Không thể kết nối dịch vụ đăng ký ({type(exc).__name__}).",
        ) from exc

    if resp.status_code in (200, 201):
        data = resp.json()
        return {"id": data.get("id"), "email": data.get("email"), "registered": True}

    body = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
    msg = str(body.get("msg") or body.get("message") or body.get("error_description") or "")
    if "already" in msg.lower() or "registered" in msg.lower() or resp.status_code == 422:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email này đã được đăng ký. Hãy chuyển sang tab Đăng nhập.",
        )
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail=msg or "Không thể tạo tài khoản lúc này.",
    )
