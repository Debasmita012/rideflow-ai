
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from app.core.config import settings
from app.api.v1.endpoints import (
    auth,
    users,
    rides,
    ai,
    drivers,
    tracking,
    payments,
    admin,
    safety,
    features
)
from app.db.database import engine, Base, SessionLocal
from app.db.redis import check_redis
from app.events.producer import start_producer, stop_producer
from app.models import User, UserRole
from app import models


def _init_sentry():
    """Initialize Sentry error monitoring when SENTRY_DSN is configured."""
    if not settings.SENTRY_DSN:
        return

    try:
        import sentry_sdk

        sentry_sdk.init(
            dsn=settings.SENTRY_DSN,
            environment=settings.SENTRY_ENVIRONMENT,
            traces_sample_rate=settings.SENTRY_TRACES_SAMPLE_RATE,
            send_default_pii=False,
        )
        print("Sentry monitoring initialized!")
    except Exception as exc:
        print(f"Sentry initialization skipped: {exc}")


_init_sentry()


def _ensure_postgres_enums():
    """Ensure new enum values (e.g. IN_PROGRESS) exist on existing Postgres DBs."""
    if engine.dialect.name != "postgresql":
        return

    try:
        with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
            conn.execute(
                text(
                    "ALTER TYPE ridestatus ADD VALUE IF NOT EXISTS 'IN_PROGRESS'"
                )
            )
    except Exception as exc:
        print(f"Enum migration check skipped: {exc}")


# -----------------------------------------
# APPLICATION LIFESPAN
# -----------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):

    # Initialize database tables
    print("Initializing database...")

    Base.metadata.create_all(bind=engine)
    _ensure_postgres_enums()

    print("Database initialized successfully!")

    # Initialize Kafka producer
    print("Starting Kafka producer...")

    try:
        await start_producer()
        app.state.kafka_available = True
        print("Kafka producer started successfully!")

    except Exception as exc:
        app.state.kafka_available = False
        print(f"Kafka producer startup failed: {exc}")

    try:
        yield

    finally:
        # Stop Kafka producer during shutdown
        if app.state.kafka_available:
            print("Stopping Kafka producer...")
            await stop_producer()
            print("Kafka producer stopped.")

        print("RideFlow AI shutting down...")


# -----------------------------------------
# FASTAPI APPLICATION
# -----------------------------------------

app = FastAPI(
    title="RideFlow AI",
    description="Intelligent Ride Hailing Platform",
    version="1.0.0",
    lifespan=lifespan
)


# -----------------------------------------
# CORS CONFIGURATION
# -----------------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in settings.CORS_ORIGINS.split(",")
        if origin.strip()
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


# -----------------------------------------
# API ROUTERS
# -----------------------------------------

app.include_router(
    auth.router,
    prefix="/api/v1"
)

app.include_router(
    users.router,
    prefix="/api/v1"
)
app.include_router(
    drivers.router,
    prefix="/api/v1"
)
app.include_router(
    rides.router,
    prefix="/api/v1"
)

app.include_router(
    ai.router,
    prefix="/api/v1"
)
app.include_router(
    payments.router,
    prefix="/api/v1"
)

app.include_router(
    admin.router,
    prefix="/api/v1"
)
app.include_router(
    safety.router,
    prefix="/api/v1"
)
app.include_router(
    features.router,
    prefix="/api/v1"
)
app.include_router(tracking.router)

# -----------------------------------------
# ROOT ENDPOINT
# -----------------------------------------

@app.get("/")
def root():
    return {
        "name": "RideFlow AI",
        "message": "Welcome to RideFlow AI API",
        "version": "1.0.0"
    }


# -----------------------------------------
# API INFORMATION
# -----------------------------------------

@app.get("/api/v1/")
def api_information():
    return {
        "application": "RideFlow AI",
        "api_version": "v1",
        "documentation": "/docs"
    }


# -----------------------------------------
# HEALTH CHECK
# -----------------------------------------

@app.get("/api/v1/health")
def health_check():

    database_status = "healthy"
    redis_status = "healthy"

    # Check PostgreSQL
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))

    except Exception as exc:
        print(f"PostgreSQL health check failed: {exc}")
        database_status = "unhealthy"

    # Check Redis
    try:
        if not check_redis():
            redis_status = "unhealthy"

    except Exception as exc:
        print(f"Redis health check failed: {exc}")
        redis_status = "unhealthy"

    # Check Kafka
    kafka_status = (
        "healthy"
        if getattr(app.state, "kafka_available", False)
        else "unhealthy"
    )

    overall = (
        "healthy"
        if database_status == "healthy"
        and redis_status == "healthy"
        and kafka_status == "healthy"
        else "degraded"
    )

    return {
        "status": overall,
        "services": {
            "database": database_status,
            "redis": redis_status,
            "kafka": kafka_status
        }
    }
