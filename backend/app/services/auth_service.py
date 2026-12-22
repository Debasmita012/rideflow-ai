
from sqlalchemy.orm import Session

from app.models.user import User, UserRole
from app.schemas.user import UserRegister
from app.core.security import hash_password, verify_password


def register_user(db: Session, user_data: UserRegister) -> User:
    existing_user = db.query(User).filter(
        User.email == user_data.email
    ).first()

    if existing_user:
        raise ValueError("Email is already registered")

    # Public registration must never create admin accounts.
    if user_data.role == UserRole.ADMIN:
        raise ValueError("Admin registration is not allowed")

    user = User(
        full_name=user_data.full_name.strip(),
        email=str(user_data.email).lower(),
        hashed_password=hash_password(user_data.password),
        role=user_data.role,
        is_active=True
    )

    try:
        db.add(user)
        db.commit()
        db.refresh(user)
        return user

    except Exception:
        db.rollback()
        raise


def authenticate_user(
    db: Session,
    email: str,
    password: str
):
    user = db.query(User).filter(
        User.email == email.lower()
    ).first()

    if user is None:
        return None

    if not verify_password(password, user.hashed_password):
        return None

    if not user.is_active:
        return None

    return user
