export type UserRole = "passenger" | "driver" | "admin";

export type VehicleType = "go" | "comfort" | "xl" | "premium";

export type RideStatus =
  | "requested"
  | "searching"
  | "driver_assigned"
  | "in_progress"
  | "cancelled"
  | "completed";

export type PaymentMethod = "cash" | "mock_upi" | "mock_card";

export type PaymentStatus = "pending" | "success" | "failed" | "refunded";

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  vehicle_type?: VehicleType | null;
  is_active: boolean;
  created_at?: string;
}

export interface Fare {
  distance_km: number;
  estimated_duration_min: number;
  estimated_fare: number;
  vehicle_type: VehicleType;
  base_fare?: number | null;
  surge_multiplier?: number;
  demand_level?: string;
  surge_reason?: string;
}

export interface SOSAlertItem {
  id: number;
  ride_id: number;
  user_id: number;
  reporter_name: string;
  reporter_role: string;
  pickup_address: string | null;
  destination_address: string | null;
  latitude: number | null;
  longitude: number | null;
  note: string | null;
  status: "active" | "resolved";
  created_at: string;
  resolved_at: string | null;
}

export interface Ride {
  id: number;
  passenger_id: number;
  driver_id: number | null;
  driver_name?: string | null;
  driver_vehicle_type?: string | null;
  pickup_address: string;
  destination_address: string;
  pickup_latitude?: number | null;
  pickup_longitude?: number | null;
  destination_latitude?: number | null;
  destination_longitude?: number | null;
  vehicle_type: VehicleType;
  distance_km: number;
  estimated_duration_min: number;
  estimated_fare: number;
  status: RideStatus;
  created_at?: string;
}

export interface DriverRequest {
  id: number;
  passenger_id: number;
  pickup_address: string;
  destination_address: string;
  pickup_latitude: number;
  pickup_longitude: number;
  destination_latitude: number;
  destination_longitude: number;
  vehicle_type: VehicleType;
  distance_km: number;
  estimated_duration_min: number;
  estimated_fare: number;
  distance_to_pickup_km?: number | null;
  status: RideStatus;
  created_at?: string;
}

export interface Payment {
  id: number;
  ride_id: number;
  passenger_id: number;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  transaction_reference: string | null;
  created_at: string;
}

export interface DriverStatusResponse {
  driver_id: number;
  vehicle_type: VehicleType | null;
  is_online: boolean;
  location: { latitude: number; longitude: number } | null;
  completed_trips: number;
  total_earnings: number;
  active_ride: Ride | null;
}

export interface DriverRidesResponse {
  completed_trips: number;
  total_earnings: number;
  rides: Ride[];
}

export interface AdminDashboardData {
  users: {
    total: number;
    passengers: number;
    drivers: number;
    online_drivers: number;
  };
  rides: {
    total: number;
    active: number;
    completed: number;
    cancelled: number;
    by_vehicle: Record<string, number>;
  };
  payments: {
    successful_transactions: number;
    total_revenue: number;
  };
}

export interface AdminRide {
  id: number;
  passenger_id: number;
  driver_id: number | null;
  pickup: string;
  destination: string;
  vehicle_type?: string;
  distance_km?: number;
  estimated_duration_min?: number;
  fare: number;
  status: RideStatus;
  created_at: string;
}

export interface VehicleOption {
  type: VehicleType;
  name: string;
  description: string;
  seats: number;
  icon: string;
}

export const VEHICLE_OPTIONS: VehicleOption[] = [
  {
    type: "go",
    name: "RideFlow Go",
    description: "Affordable everyday rides",
    seats: 4,
    icon: "🚗",
  },
  {
    type: "comfort",
    name: "RideFlow Comfort",
    description: "Extra comfort for your journey",
    seats: 4,
    icon: "🚘",
  },
  {
    type: "xl",
    name: "RideFlow XL",
    description: "Spacious rides for groups",
    seats: 6,
    icon: "🚙",
  },
  {
    type: "premium",
    name: "RideFlow Premium",
    description: "Luxury travel experience",
    seats: 4,
    icon: "🚖",
  },
];

export const getVehicleLabel = (type?: string | null): string => {
  const found = VEHICLE_OPTIONS.find((v) => v.type === type);
  return found ? found.name : (type || "Standard").toUpperCase();
};

export const getRoleHomePath = (role?: UserRole | null): string => {
  if (role === "driver") return "/driver";
  if (role === "admin") return "/admin";
  return "/booking";
};

export const formatStatusLabel = (status: string): string =>
  status
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
