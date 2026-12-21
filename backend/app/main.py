from app.api.v1.endpoints import rides
from contextlib import asynccontextmanager
from app.events.producer import start_producer, stop_producer
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from app.api.v1.endpoints import ai
from app.core.config import settings
from app.db.database import engine, Base, SessionLocal
from app.db.redis import check_redis
from app.models import User, UserRole
from app.api.v1.endpoints import auth, users


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create initial tables during development.
    # Use Alembic migrations for subsequent schema changes.
    Base.metadata.create_all(bind=engine)
    yield
    engine.dispose()


app = FastAPI(
    title="RideFlow AI API",
    description="Intelligent real-time ride-hailing platform",
    version="1.0.0",
    lifespan=lifespan
)
app.include_router(
    rides.router,
    prefix="/api/v1"
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)
app.include_router(ai.router, prefix="/api/v1")

app.include_router(
    auth.router,
    prefix="/api/v1"
)

app.include_router(
    users.router,
    prefix="/api/v1"
)


@app.get("/")
def root():
    return {
        "name": "RideFlow AI",
        "message": "Welcome to RideFlow AI API",
        "version": "1.0.0"
    }


@app.get("/api/v1/")
def api_information():
    return {
        "application": "RideFlow AI",
        "api_version": "v1",
        "documentation": "/docs"
    }

@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    await start_producer()
    try:
        yield
    finally:
        await stop_producer()
@app.get("/api/v1/health")
def health_check():
    database_status = "healthy"
    redis_status = "healthy"

    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
    except Exception:
        database_status = "unhealthy"

    if not check_redis():
        redis_status = "unhealthy"

    overall = (
        "healthy"
        if database_status == "healthy"
        and redis_status == "healthy"
        else "degraded"
    )

    return {
        "status": overall,
        "services": {
            "database": database_status,
            "redis": redis_status
        }
    }
