export type UserRole = 'STUDENT' | 'OPERATOR';

export interface UiConfig {
  theme?: 'light' | 'dark';
  layout?: 'default' | 'compact';
  language?: 'vi' | 'en';
}

export interface UserProfile {
  id: string;
  phone: string;
  full_name: string;
  email?: string | null;
  role: UserRole;
  wallet_balance: number;
  green_points: number;
  ui_config?: UiConfig | null;
}

export interface AuthResponse {
  access_token: string;
  user: UserProfile;
}

export type VehicleType = 'E_BIKE' | 'E_MOTO';
export type VehicleStatus = 'AVAILABLE' | 'RESERVED' | 'IN_USE' | 'CHARGING' | 'MAINTENANCE';
export type SlotStatus = 'AVAILABLE' | 'RESERVED' | 'OCCUPIED' | 'MAINTENANCE';
export type ChargerStatus = 'AVAILABLE' | 'CHARGING' | 'FAULT' | 'MAINTENANCE';

export interface HubSummary {
  id: string;
  name: string;
  hub_type: string;
  address?: string | null;
  max_parking_capacity: number;
  available_vehicles: number;
  available_slots: number;
  available_chargers: number;
  occupancy_pct: number;
  is_overloaded: boolean;
}

export interface VehicleItem {
  id: string;
  code: string;
  vehicle_type: VehicleType;
  ownership_type: 'SHARED' | 'PRIVATE';
  battery_pct: number;
  status: VehicleStatus;
  version: number;
  current_hub_id?: string | null;
  current_slot_id?: string | null;
}

export interface ParkingSlotItem {
  id: string;
  slot_code: string;
  has_charger: boolean;
  status: SlotStatus;
  version: number;
  charging_points?: {
    id: string;
    power_kw: number;
    status: ChargerStatus;
    version: number;
  } | null;
}

export interface HubDetail extends HubSummary {
  parking_slots: ParkingSlotItem[];
  vehicles: VehicleItem[];
}

export interface IncentivePreview {
  hub_id: string;
  discount_pct: number;
  bonus_points: number;
  applied_rules: Array<{
    id: string;
    rule_name: string;
    discount_pct: number;
    reward_points: number;
  }>;
}

export interface ReservationItem {
  id: string;
  hub_id: string;
  vehicle_id?: string | null;
  status: 'CONFIRMED' | 'CHECKED_IN' | 'CANCELLED' | 'EXPIRED';
  expires_at: string;
  vehicles?: VehicleItem | null;
}

export interface TripItem {
  id: string;
  vehicle_id: string;
  start_hub_id: string;
  end_hub_id?: string | null;
  start_time: string;
  end_time?: string | null;
  status: 'ONGOING' | 'COMPLETED';
  vehicles?: VehicleItem | null;
}

export interface TransactionItem {
  id: string;
  reference_type: 'TRIP' | 'CHARGING' | 'TOPUP' | 'INCENTIVE';
  amount: number;
  points_delta: number;
  status: string;
  created_at: string;
}

export interface WalletSummary {
  user_id: string;
  full_name: string;
  wallet_balance: number;
  green_points: number;
  recent_transactions: TransactionItem[];
}