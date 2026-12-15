
# RideFlow AI - System Architecture

## Frontend

React + TypeScript

Responsible for:
- Passenger interface
- Driver interface
- Admin interface

## Backend

FastAPI

Responsible for:
- Authentication
- Ride management
- Driver matching
- Business logic

## PostgreSQL

Stores:
- Users
- Drivers
- Vehicles
- Rides
- Payments
- Ratings

## Redis

Handles:
- Driver locations
- Geospatial indexing
- Caching
- Temporary ride state

## WebSockets

Provides real-time driver tracking.

## Kafka

Processes asynchronous ride events.

## AI Service

Provides ETA prediction and demand forecasting.

## Infrastructure

- Docker
- GitHub Actions
- Vercel
- Railway
- Sentry
