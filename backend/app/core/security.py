import base64
import hashlib
import hmac
import json
import time
from typing import List, Optional, Sequence
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel
from backend.app.core.config import settings

VALID_ROLES = {
    "GOVERNMENT_OFFICIAL",
    "PROJECT_MANAGER",
    "ADMIN",
    "AUDITOR",
}

ASSESSMENT_WRITE_ROLES = {"GOVERNMENT_OFFICIAL", "PROJECT_MANAGER", "ADMIN"}
ASSESSMENT_READ_ROLES = {"GOVERNMENT_OFFICIAL", "PROJECT_MANAGER", "ADMIN", "AUDITOR"}

bearer_scheme = HTTPBearer(auto_error=False)


class AuthenticatedUser(BaseModel):
    user_id: str
    username: str
    full_name: str
    role: str
    department: str = "Cabinet Secretariat (PMO)"


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * ((4 - len(data) % 4) % 4)
    return base64.urlsafe_b64decode(data + padding)


def create_access_token(user: AuthenticatedUser, expires_minutes: Optional[int] = None) -> str:
    """Create an HMAC-SHA256 signed bearer token for PAIMANA role-based access."""
    ttl = (expires_minutes or settings.AUTH_TOKEN_EXPIRE_MINUTES) * 60
    header = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode("utf-8"))
    payload_dict = {
        "sub": user.user_id,
        "username": user.username,
        "full_name": user.full_name,
        "role": user.role,
        "department": user.department,
        "exp": int(time.time()) + ttl,
        "iat": int(time.time()),
    }
    payload = _b64url_encode(json.dumps(payload_dict).encode("utf-8"))
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = hmac.new(settings.SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header}.{payload}.{_b64url_encode(sig)}"


def verify_access_token(token: str) -> AuthenticatedUser:
    """Verify HMAC-SHA256 token signature, expiration, and role."""
    try:
        parts = token.split(".")
        if len(parts) != 3:
            raise ValueError("Invalid token format")
        header_b64, payload_b64, sig_b64 = parts
        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        expected_sig = hmac.new(
            settings.SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256
        ).digest()
        provided_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, provided_sig):
            raise ValueError("Invalid token signature")

        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            raise ValueError("Token expired")

        role = payload.get("role", "")
        if role not in VALID_ROLES:
            raise ValueError("Invalid role")

        return AuthenticatedUser(
            user_id=payload["sub"],
            username=payload["username"],
            full_name=payload.get("full_name", payload["username"]),
            role=role,
            department=payload.get("department", "Ministry Infrastructure Division"),
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired authentication credentials: {exc}",
            headers={"WWW-Authenticate": "Bearer"},
        )


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> AuthenticatedUser:
    """Authenticate caller using Bearer token."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Provide a valid Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return verify_access_token(credentials.credentials)


def get_optional_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> Optional[AuthenticatedUser]:
    """Return authenticated user if Bearer token is provided; None if anonymous."""
    if credentials is None:
        return None
    if credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication scheme.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return verify_access_token(credentials.credentials)


def require_roles(allowed_roles: Sequence[str]):
    """FastAPI dependency enforcing role-based authorization."""
    allowed_set = set(allowed_roles)

    def _dependency(user: AuthenticatedUser = Depends(get_current_user)) -> AuthenticatedUser:
        if user.role not in allowed_set:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    f"Role '{user.role}' is not authorized for this operation. "
                    f"Required role: {', '.join(sorted(allowed_set))}."
                ),
            )
        return user

    return _dependency
