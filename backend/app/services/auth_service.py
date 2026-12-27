
from sqlalchemy.orm import Session

from app.models.user import User, UserRole
from app.schemas.user import UserRegister
from app.core.security import hash_password, verify_password


VALID_VEHICLE_TYPES = {"go", "comfort", "xl", "premium"}


def register_user(db: Session, user_data: UserRegister) -> User:
    existing_user = db.query(User).filter(
        User.email == user_data.email
    ).first()

    if existing_user:
        raise ValueError("Email is already registered")

    if user_data.role == UserRole.ADMIN:
        raise ValueError("Admin registration is not allowed")

    if user_data.role == UserRole.DRIVER:
        if user_data.vehicle_type not in VALID_VEHICLE_TYPES:
            raise ValueError(
                "Drivers must select a valid vehicle category"
            )
        vehicle_type = user_data.vehicle_type
    else:
        if user_data.vehicle_type is not None:
            raise ValueError(
                "Passengers cannot register with a driver vehicle"
            )
        vehicle_type = None

    user = User(
        full_name=user_data.full_name.strip(),
        email=str(user_data.email).lower(),
        hashed_password=hash_password(user_data.password),
        role=user_data.role,
        vehicle_type=vehicle_type,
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
