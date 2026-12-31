
# RideFlow AI

An intelligent real-time ride-hailing platform
connecting passengers with nearby drivers.

## Problem Statement

People requiring local transportation can face
difficulties finding available drivers and estimating
their arrival time.

RideFlow AI aims to improve this experience through
real-time driver matching, GPS tracking and
AI-powered ETA prediction.

## Tech Stack

- React + TypeScript
- Python + FastAPI
- PostgreSQL + PostGIS
- Redis
- WebSockets
- Apache Kafka
- XGBoost
- Docker
- GitHub Actions
- Sentry



### Backend

cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload

### Frontend

cd frontend
npm install
npm run dev

## Standout features

The passenger experience now includes:

- Dynamic, transparent demand pricing and weighted driver matching (already part of the ride flow).
- SOS alerts and trip-sharing summaries for active rides (already part of the ride flow).
- Scheduled rides: `POST /api/v1/features/scheduled-rides`, `GET /api/v1/features/scheduled-rides` and `DELETE /api/v1/features/scheduled-rides/{id}`.
- Pooling discovery: `GET /api/v1/features/pool-suggestions?ride_id={id}` returns compatible open rides without changing the existing booking contract.
- Wallet and rewards: open `/wallet`, or use `GET /api/v1/features/wallet` and `POST /api/v1/features/wallet/promo` (`WELCOME10` and `RIDEFLOW25` are demo codes).
- Verified support assistant: `POST /api/v1/features/support` answers from ride/account state and returns `verified: true` with its data source.

## Deployment checklist

### Backend (Railway, Render, or a container host)

1. Deploy the `backend` directory using the existing [Dockerfile](backend/Dockerfile) or run `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
2. Set `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `KAFKA_BOOTSTRAP_SERVERS`, and `CORS_ORIGINS`. `CORS_ORIGINS` must include the deployed frontend URL.
3. Keep PostgreSQL, Redis, and Kafka/Redpanda reachable from the backend. The application creates the new `scheduled_rides`, `wallets`, and `wallet_transactions` tables at startup through `Base.metadata.create_all`.
4. For production, replace `create_all` with an Alembic migration before making schema changes and use a managed payment provider instead of the current mock payment methods.

### Frontend (Vercel or a static host)

1. Set `VITE_API_URL` to the public backend URL (no trailing slash).
2. Build with `npm run build` from `frontend` and publish `frontend/dist`.
3. Configure SPA fallback to `index.html` (the included [vercel.json](frontend/vercel.json) already does this for Vercel).

### Production hardening before launch

- Add a scheduled worker to convert due scheduled rides into normal rides and notify matching drivers.
- Replace coordinate-gap pooling suggestions with a routing provider and consent-based multi-passenger assignment.
- Connect the support assistant to an approved LLM only behind server-side ride-data retrieval and audit logging.
- Add real driver verification documents, emergency-contact notifications, rate limits, and an external SOS escalation channel.
