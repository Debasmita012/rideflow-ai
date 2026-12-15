
# RideFlow AI - Database Design

## Users

- id (Primary Key)
- full_name
- email (Unique)
- hashed_password
- role
- is_active
- created_at

## Drivers

- id (Primary Key)
- user_id (Foreign Key)
- license_number
- verification_status
- availability_status

## Vehicles

- id (Primary Key)
- driver_id (Foreign Key)
- vehicle_type
- registration_number

## Rides

- id (Primary Key)
- passenger_id (Foreign Key)
- driver_id (Foreign Key)
- pickup_latitude
- pickup_longitude
- destination_latitude
- destination_longitude
- fare
- status
- created_at

## Ride Requests

- id (Primary Key)
- ride_id (Foreign Key)
- driver_id (Foreign Key)
- status
- requested_at

## Ratings

- id (Primary Key)
- ride_id (Foreign Key)
- passenger_id (Foreign Key)
- driver_id (Foreign Key)
- rating
- review
