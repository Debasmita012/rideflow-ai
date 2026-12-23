
from getpass import getpass

from app.db.database import SessionLocal
from app.models.user import User, UserRole
from app.core.security import hash_password


def create_admin():
    db = SessionLocal()

    try:
        full_name = input("Admin name: ").strip()
        email = input("Admin email: ").strip().lower()
        password = getpass("Admin password (minimum 12 characters): ")

        if len(full_name) < 2:
            raise ValueError("Name must contain at least 2 characters")

        if len(password) < 12:
            raise ValueError("Password must contain at least 12 characters")

        existing = db.query(User).filter(
            User.email == email
        ).first()

        if existing:
            raise ValueError("This email is already registered")

        admin = User(
            full_name=full_name,
            email=email,
            hashed_password=hash_password(password),
            role=UserRole.ADMIN,
            is_active=True
        )

        db.add(admin)
        db.commit()

        print("Admin account created successfully!")

    except Exception as exc:
        db.rollback()
        print("Error:", exc)

    finally:
        db.close()


if __name__ == "__main__":
    create_admin()
