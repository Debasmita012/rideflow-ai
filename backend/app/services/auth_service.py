
from sqlalchemy.orm import Session

from app.models.user import User, UserRole
from app.schemas.user import UserRegister
from app.core.security import hash_password, verify_password


def register_user(data: UserRegister, db: Session):
    existing_user = db.query(User).filter(
        User.email == data.email
    ).first()

    if existing_user:
        raise ValueError("Email already registered")

    if data.role == UserRole.ADMIN:
        raise ValueError("Admin registration is not allowed")

    user = User(
        full_name=data.full_name,
        email=str(data.email).lower(),
        hashed_password=hash_password(data.password),
        role=data.role
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    return user


def authenticate_user(email: str, password: str, db: Session):
    user = db.query(User).filter(
        User.email == email.lower()
    ).first()

    if not user:
        return None

    if not verify_password(password, user.hashed_password):
        return None

    if not user.is_active:
        return None

    return user
