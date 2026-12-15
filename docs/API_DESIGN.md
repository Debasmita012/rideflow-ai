
# RideFlow AI - API Design

Base URL: /api/v1

## Authentication

POST /auth/register
POST /auth/login

## Users

GET /users/me

## Health

GET /health

## Future Ride APIs

POST /rides
GET /rides/{ride_id}
POST /rides/{ride_id}/accept
POST /rides/{ride_id}/start
POST /rides/{ride_id}/complete

## Future Real-Time APIs

WS /ws/driver/location
WS /ws/rides/{ride_id}/tracking
