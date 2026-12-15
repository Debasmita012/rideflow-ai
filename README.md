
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

## Current Progress

### Day 1
- [x] React frontend initialized
- [x] FastAPI backend initialized
- [x] Health check API created
- [x] Frontend connected to backend

## Running Locally

### Backend

cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload

### Frontend

cd frontend
npm install
npm run dev
