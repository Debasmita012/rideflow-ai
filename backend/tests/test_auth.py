
import os

os.environ.setdefault(
    "DATABASE_URL",
    "sqlite:///./test.db"
)
os.environ.setdefault(
    "REDIS_URL",
    "redis://localhost:6379/0"
)
os.environ.setdefault(
    "JWT_SECRET",
    "test-secret-key-for-testing-only"
)

from fastapi.testclient import TestClient

from app.main import app
from app.db.database import Base, engine


Base.metadata.create_all(bind=engine)

client = TestClient(app)


def test_root_endpoint():
    response = client.get("/")

    assert response.status_code == 200
    assert response.json()["name"] == "RideFlow AI"


def test_api_information():
    response = client.get("/api/v1/")

    assert response.status_code == 200
    assert response.json()["api_version"] == "v1"


def test_registration():
    response = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Test Passenger",
            "email": "passenger_test@example.com",
            "password": "StrongPassword123",
            "role": "passenger"
        }
    )
   
    assert response.status_code == 201
    assert response.json()["email"] == "passenger_test@example.com"


def test_duplicate_registration():
    client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Test Passenger",
            "email": "duplicate@example.com",
            "password": "StrongPassword123",
            "role": "passenger"
        }
    )

    response = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Another Passenger",
            "email": "duplicate@example.com",
            "password": "StrongPassword123",
            "role": "passenger"
        }
    )

    assert response.status_code == 400


def test_login():
    client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Login Passenger",
            "email": "login@example.com",
            "password": "StrongPassword123",
            "role": "passenger"
        }
    )

    response = client.post(
        "/api/v1/auth/login",
        json={
            "email": "login@example.com",
            "password": "StrongPassword123"
        }
    )

    assert response.status_code == 200
    assert "access_token" in response.json()


def test_invalid_login():
    response = client.post(
        "/api/v1/auth/login",
        json={
            "email": "unknown@example.com",
            "password": "wrongpassword"
        }
    )

    assert response.status_code == 401


def test_protected_profile():
    response = client.get("/api/v1/users/me")

    assert response.status_code == 401
