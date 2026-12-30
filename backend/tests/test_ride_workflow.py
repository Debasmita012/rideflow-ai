import os
import sys

os.environ["DATABASE_URL"] = "sqlite:///./test.db"
os.environ.setdefault("REDIS_URL", "redis://localhost:6379/0")
os.environ.setdefault("JWT_SECRET", "test-secret-key-for-testing-only")

from unittest.mock import patch
from fastapi.testclient import TestClient

from app.main import app
from app.db.database import Base, engine, SessionLocal
from app.models.user import User, UserRole
from app.core.security import hash_password


Base.metadata.create_all(bind=engine)
client = TestClient(app)


def _register_and_login(email: str, role: str, vehicle_type: str | None = None):
    payload = {
        "full_name": f"Test {role.title()}",
        "email": email,
        "password": "StrongPassword123",
        "role": role,
    }
    if vehicle_type:
        payload["vehicle_type"] = vehicle_type

    reg = client.post("/api/v1/auth/register", json=payload)
    assert reg.status_code in (201, 400), reg.text

    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "StrongPassword123"},
    )
    assert login.status_code == 200, login.text
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _ensure_admin_headers(email: str = "admin_workflow@example.com"):
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email).first()
        if not user:
            user = User(
                full_name="Workflow Admin",
                email=email,
                hashed_password=hash_password("StrongPassword123"),
                role=UserRole.ADMIN,
                is_active=True,
            )
            db.add(user)
            db.commit()
    finally:
        db.close()

    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "StrongPassword123"},
    )
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def test_full_ride_payment_and_admin_lifecycle():
    passenger_headers = _register_and_login("wf_passenger@example.com", "passenger")
    driver_go_headers = _register_and_login("wf_driver_go@example.com", "driver", "go")
    driver_xl_headers = _register_and_login("wf_driver_xl@example.com", "driver", "xl")
    admin_headers = _ensure_admin_headers()

    ride_payload = {
        "pickup_address": "Esplanade, Kolkata",
        "destination_address": "Salt Lake Sector V, Kolkata",
        "pickup_latitude": 22.5646,
        "pickup_longitude": 88.3522,
        "destination_latitude": 22.5735,
        "destination_longitude": 88.4331,
        "vehicle_type": "go",
    }

    # 1. Profile includes vehicle_type
    me_driver = client.get("/api/v1/users/me", headers=driver_go_headers)
    assert me_driver.status_code == 200
    assert me_driver.json()["vehicle_type"] == "go"

    # 2. Fare estimate uses AI ETA model
    fare_res = client.post("/api/v1/rides/fare", json=ride_payload, headers=passenger_headers)
    assert fare_res.status_code == 200, fare_res.text
    assert fare_res.json()["estimated_fare"] > 0
    assert fare_res.json()["estimated_duration_min"] >= 1

    # 3. Book ride -> status is searching, driver_id is None
    book_res = client.post("/api/v1/rides/", json=ride_payload, headers=passenger_headers)
    assert book_res.status_code == 201, book_res.text
    ride = book_res.json()
    ride_id = ride["id"]
    assert ride["status"] == "searching"
    assert ride["driver_id"] is None

    # 4. Compatible driver sees request, incompatible XL driver does not
    with patch("app.api.v1.endpoints.drivers.get_driver_location", return_value=(22.5726, 88.3639)):
        go_reqs = client.get("/api/v1/drivers/requests", headers=driver_go_headers)
        xl_reqs = client.get("/api/v1/drivers/requests", headers=driver_xl_headers)
    assert any(r["id"] == ride_id for r in go_reqs.json()["requests"])
    assert all(r["id"] != ride_id for r in xl_reqs.json()["requests"])

    # 5. Offline driver cannot accept ride
    with patch("app.api.v1.endpoints.drivers.is_driver_online", return_value=False):
        offline_accept = client.post(
            f"/api/v1/drivers/rides/{ride_id}/accept",
            headers=driver_go_headers,
        )
    assert offline_accept.status_code == 409

    # 6. Online compatible driver accepts ride
    with (
        patch("app.api.v1.endpoints.drivers.is_driver_online", return_value=True),
        patch("app.api.v1.endpoints.drivers.get_driver_location", return_value=(22.5726, 88.3639)),
    ):
        accept_res = client.post(
            f"/api/v1/drivers/rides/{ride_id}/accept",
            headers=driver_go_headers,
        )
    assert accept_res.status_code == 200, accept_res.text
    assert accept_res.json()["status"] == "driver_assigned"

    # 7. Cannot complete before starting trip
    premature_complete = client.post(
        f"/api/v1/drivers/rides/{ride_id}/complete",
        headers=driver_go_headers,
    )
    assert premature_complete.status_code == 409

    # 8. Start trip -> in_progress
    start_res = client.post(
        f"/api/v1/drivers/rides/{ride_id}/start",
        headers=driver_go_headers,
    )
    assert start_res.status_code == 200, start_res.text
    assert start_res.json()["status"] == "in_progress"

    # 9. Update location while in_progress succeeds
    with patch("app.api.v1.endpoints.drivers.update_driver_location", return_value=True):
        loc_res = client.post(
            "/api/v1/drivers/location",
            json={"latitude": 22.57, "longitude": 88.39},
            headers=driver_go_headers,
        )
    assert loc_res.status_code == 200, loc_res.text

    # 10. Cannot cancel once in_progress
    bad_cancel = client.post(
        f"/api/v1/rides/{ride_id}/cancel",
        headers=passenger_headers,
    )
    assert bad_cancel.status_code == 400

    # 11. Complete trip -> completed
    complete_res = client.post(
        f"/api/v1/drivers/rides/{ride_id}/complete",
        headers=driver_go_headers,
    )
    assert complete_res.status_code == 200, complete_res.text
    assert complete_res.json()["status"] == "completed"

    # 12. Driver trip history & earnings reflect completed trip
    driver_rides = client.get("/api/v1/drivers/rides", headers=driver_go_headers)
    assert driver_rides.status_code == 200
    assert driver_rides.json()["completed_trips"] >= 1
    assert driver_rides.json()["total_earnings"] > 0

    # 13. Passenger pays for completed ride (mock UPI) & duplicate blocked
    pay_res = client.post(
        "/api/v1/payments/process",
        json={"ride_id": ride_id, "method": "mock_upi"},
        headers=passenger_headers,
    )
    assert pay_res.status_code == 200, pay_res.text
    assert pay_res.json()["status"] == "success"
    assert pay_res.json()["transaction_reference"].startswith("MOCK-")

    dup_pay = client.post(
        "/api/v1/payments/process",
        json={"ride_id": ride_id, "method": "cash"},
        headers=passenger_headers,
    )
    assert dup_pay.status_code == 400

    receipt_res = client.get(
        f"/api/v1/payments/ride/{ride_id}",
        headers=passenger_headers,
    )
    assert receipt_res.status_code == 200
    assert receipt_res.json()["ride_id"] == ride_id

    # 14. Admin dashboard protected from passengers & works for admin
    forbidden_admin = client.get("/api/v1/admin/dashboard", headers=passenger_headers)
    assert forbidden_admin.status_code == 403

    with patch("app.api.v1.endpoints.admin.count_online_drivers", return_value=1):
        dash = client.get("/api/v1/admin/dashboard", headers=admin_headers)
    assert dash.status_code == 200, dash.text
    body = dash.json()
    assert body["users"]["online_drivers"] == 1
    assert body["rides"]["completed"] >= 1
    assert body["payments"]["total_revenue"] > 0


def test_cancel_searching_ride():
    passenger_headers = _register_and_login("wf_cancel@example.com", "passenger")
    book_res = client.post(
        "/api/v1/rides/",
        json={
            "pickup_address": "Park Street, Kolkata",
            "destination_address": "New Town, Kolkata",
            "pickup_latitude": 22.5519,
            "pickup_longitude": 88.3525,
            "destination_latitude": 22.5867,
            "destination_longitude": 88.4773,
            "vehicle_type": "comfort",
        },
        headers=passenger_headers,
    )
    assert book_res.status_code == 201
    ride_id = book_res.json()["id"]

    cancel_res = client.post(f"/api/v1/rides/{ride_id}/cancel", headers=passenger_headers)
    assert cancel_res.status_code == 200
    assert cancel_res.json()["status"] == "cancelled"


def test_demand_matching_and_sos_features():
    passenger_headers = _register_and_login("wf_standout_p@example.com", "passenger")
    driver_headers = _register_and_login("wf_standout_d@example.com", "driver", "go")
    admin_headers = _ensure_admin_headers()

    # 1. Demand prediction endpoint returns multiplier & 6-hour forecast
    with patch("app.services.demand_service.count_online_drivers", return_value=2):
        demand_res = client.get("/api/v1/ai/demand", headers=passenger_headers)
    assert demand_res.status_code == 200, demand_res.text
    demand_data = demand_res.json()
    assert demand_data["current"]["surge_multiplier"] >= 1.0
    assert len(demand_data["forecast"]) == 6

    # 2. Ranked intelligent driver matching returns scored match
    driver_me = client.get("/api/v1/users/me", headers=driver_headers).json()
    mock_nearby = [
        {
            "driver_id": driver_me["id"],
            "distance_km": 1.2,
            "latitude": 22.5726,
            "longitude": 88.3639,
        }
    ]
    with patch("app.services.matching_service.find_nearby_drivers", return_value=mock_nearby):
        match_res = client.post(
            "/api/v1/drivers/ranked-matches",
            json={
                "latitude": 22.5646,
                "longitude": 88.3522,
                "vehicle_type": "go",
                "radius_km": 10,
            },
            headers=passenger_headers,
        )
    assert match_res.status_code == 200, match_res.text
    assert match_res.json()["count"] == 1
    assert match_res.json()["drivers"][0]["match_score"] > 0

    # 3. Book ride -> trigger SOS -> share summary -> admin sees & resolves alert
    ride_res = client.post(
        "/api/v1/rides/",
        json={
            "pickup_address": "Sealdah, Kolkata",
            "destination_address": "Ballygunge, Kolkata",
            "pickup_latitude": 22.5668,
            "pickup_longitude": 88.3712,
            "destination_latitude": 22.528,
            "destination_longitude": 88.3659,
            "vehicle_type": "go",
        },
        headers=passenger_headers,
    )
    assert ride_res.status_code == 201
    ride_id = ride_res.json()["id"]

    share_res = client.get(f"/api/v1/safety/share/{ride_id}", headers=passenger_headers)
    assert share_res.status_code == 200
    assert "RideFlow AI Safety Share" in share_res.json()["share_text"]

    sos_res = client.post(
        "/api/v1/safety/sos",
        json={"ride_id": ride_id, "note": "Need help urgently"},
        headers=passenger_headers,
    )
    assert sos_res.status_code == 201, sos_res.text
    alert_id = sos_res.json()["id"]

    # Passenger cannot view admin alerts list
    assert client.get("/api/v1/safety/alerts", headers=passenger_headers).status_code == 403

    alerts_res = client.get("/api/v1/safety/alerts", headers=admin_headers)
    assert alerts_res.status_code == 200
    assert alerts_res.json()["active_count"] >= 1

    resolve_res = client.post(
        f"/api/v1/safety/alerts/{alert_id}/resolve",
        headers=admin_headers,
    )
    assert resolve_res.status_code == 200
    assert resolve_res.json()["status"] == "resolved"
