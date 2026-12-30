"""Authentication and role checks for local accounts and Supabase Auth."""
import base64
import hashlib
import hmac
import secrets
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from functools import lru_cache

import jwt
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.models import Role, User
from app.db.session import get_db

ROLES = {"viewer": 0, "analyst": 1, "admin": 2}
bearer = HTTPBearer(auto_error=False)
_runtime_key = secrets.token_urlsafe(48)     # used only when SECRET_KEY is empty in development
_attempts: dict[str, deque] = defaultdict(deque)


def _key() -> str:
    return settings().secret_key or _runtime_key


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return f"scrypt${base64.b64encode(salt).decode()}${base64.b64encode(digest).decode()}"


def verify_password(password: str, stored: str | None) -> bool:
    try:
        _, salt, digest = (stored or "").split("$")
        test = hashlib.scrypt(password.encode(), salt=base64.b64decode(salt), n=2**14, r=8, p=1)
        return hmac.compare_digest(test, base64.b64decode(digest))
    except ValueError:
        return False


def limit_attempts(request: Request, maximum: int = 8, window: int = 300) -> None:
    q, t = _attempts[request.client.host if request.client else "unknown"], time.monotonic()
    while q and t - q[0] > window:
        q.popleft()
    if len(q) >= maximum:
        raise HTTPException(429, "Too many sign-in attempts. Try again in five minutes.")
    q.append(t)


def issue_token(user: User) -> str:
    n = datetime.now(timezone.utc)
    return jwt.encode(dict(sub=user.id, iat=n, exp=n + timedelta(hours=settings().token_hours), iss="fireguard"), _key(), algorithm="HS256")


@lru_cache
def _jwks() -> jwt.PyJWKClient:
    return jwt.PyJWKClient(f"{settings().supabase_url}/auth/v1/.well-known/jwks.json", cache_keys=True)


def _claims(token: str) -> dict:
    s = settings()
    if s.auth_mode == "local":
        return jwt.decode(token, _key(), algorithms=["HS256"], issuer="fireguard")
    key = _jwks().get_signing_key_from_jwt(token).key
    return jwt.decode(token, key, algorithms=["ES256", "RS256"], audience="authenticated", issuer=f"{s.supabase_url}/auth/v1")


def accounts_on() -> None:
    if not settings().accounts_enabled:
        raise HTTPException(404, "Accounts are turned off on this server.")


def downloads_on() -> None:
    if not settings().downloads_enabled:
        raise HTTPException(404, "Downloads are turned off on this server.")


def optional_user(cred: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> User | None:
    if cred is None or not settings().accounts_enabled:
        return None
    try:
        c = _claims(cred.credentials)
    except Exception as e:
        raise HTTPException(401, "Your session is not valid. Sign in again.") from e
    user = db.get(User, c["sub"])
    if user is None and settings().auth_mode == "supabase" and c.get("email"):
        viewer = db.scalar(select(Role).where(Role.name == "viewer"))
        user = User(id=c["sub"], email=c["email"], full_name=(c.get("user_metadata") or {}).get("full_name", ""), role_id=viewer.id)
        db.add(user)
        db.commit()
        db.refresh(user)
    if user is None or not user.is_active:
        raise HTTPException(401, "This account is not active.")
    return user


def require(role: str):
    def check(user: User | None = Depends(optional_user)) -> User:
        accounts_on()
        if user is None:
            raise HTTPException(401, "Sign in to use this feature.")
        if ROLES[user.role.name] < ROLES[role]:
            raise HTTPException(403, f"This feature needs the {role} role.")
        return user
    return check
