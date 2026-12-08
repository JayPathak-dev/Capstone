from fastapi import APIRouter, Depends
from backend.app.core.security import (
    AuthenticatedUser,
    create_access_token,
    get_current_user,
)
from backend.app.schemas.vulnerability import AuthTokenRequest, AuthTokenResponse

router = APIRouter(prefix="/auth", tags=["Authentication & Authorization"])


@router.post("/token", response_model=AuthTokenResponse)
def issue_session_token(req: AuthTokenRequest):
    """Issue a signed Bearer token for authorized PAIMANA official workflows."""
    user = AuthenticatedUser(
        user_id=f"usr-{req.username.lower().replace(' ', '-')}",
        username=req.username,
        full_name=req.full_name or req.username,
        role=req.role,
        department=req.department or "Cabinet Secretariat (PMO)",
    )
    token = create_access_token(user)
    return AuthTokenResponse(
        access_token=token,
        user_id=user.user_id,
        username=user.username,
        full_name=user.full_name,
        role=user.role,
        department=user.department,
    )


@router.get("/me", response_model=AuthenticatedUser)
def get_me(user: AuthenticatedUser = Depends(get_current_user)):
    """Verify current Bearer token and return authenticated official profile."""
    return user
