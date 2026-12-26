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
export type HubType = 'METRO' | 'DORM' | 'CAMPUS' | 'SERVICE';
export type HubStatus = 'ACTIVE' | 'MAINTENANCE' | 'CLOSED';
export type ChargingStatus = 'QUEUED' | 'CHARGING' | 'COMPLETED' | 'INTERRUPTED';
export type OrderStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type IncidentTargetType = 'VEHICLE' | 'CHARGING_POINT' | 'PARKING_SLOT';
export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH';
export type IncidentStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
export type IncentiveRuleType = 'RETURN_LOW_HUB' | 'OFF_PEAK_CHARGE';

export interface HubStats {
  total_slots: number;
  available_slots: number;
  available_vehicles: number;
  available_chargers: number;
  occupancy_pct: number;
  is_overloaded: boolean;
}

export interface HubSummary {
  id: string;
  name: string;
  hub_type: HubType | string;
  address?: string | null;
  latitude?: number | string;
  longitude?: number | string;
  status?: HubStatus;
  warning_threshold_pct?: number;
  max_parking_capacity: number;
  stats?: HubStats;
  // Backward-compatible flat fields
  available_vehicles?: number;
  available_slots?: number;
  available_chargers?: number;
  occupancy_pct?: number;
  is_overloaded?: boolean;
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
  hubs?: { id: string; name: string } | null;
}

export interface ParkingSlotItem {
  id: string;
  hub_id?: string;
  slot_code: string;
  has_charger: boolean;
  status: SlotStatus;
  version: number;
  charging_points?: {
    id: string;
    power_kw: number | string;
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

export interface IncentiveRuleItem {
  id: string;
  rule_name: string;
  rule_type: IncentiveRuleType;
  condition_json: Record<string, number>;
  reward_points: number;
  discount_pct: number | string;
  is_active: boolean;
  created_at: string;
}

export interface ReservationItem {
  id: string;
  hub_id: string;
  vehicle_id?: string | null;
  parking_slot_id?: string | null;
  reservation_type: 'RENTAL' | 'PRIVATE_PARKING';
  status: 'CONFIRMED' | 'CHECKED_IN' | 'CANCELLED' | 'EXPIRED';
  start_time: string;
  expires_at: string;
  hubs?: { id: string; name: string } | null;
  vehicles?: VehicleItem | null;
  parking_slots?: ParkingSlotItem | null;
}

export interface TripSettlement {
  base_cost: number;
  discount_pct: number;
  final_cost: number;
  points_used: number;
  points_discount_vnd: number;
  payable_from_wallet: number;
  base_green_points: number;
  bonus_green_points: number;
  total_green_points: number;
  applied_rules: Array<{ id: string; rule_name: string; discount_pct: number; reward_points: number }>;
}

export interface TripItem {
  id: string;
  vehicle_id: string;
  start_hub_id: string;
  end_hub_id?: string | null;
  start_time: string;
  end_time?: string | null;
  start_battery_pct?: number;
  end_battery_pct?: number | null;
  status: 'ONGOING' | 'COMPLETED';
  vehicles?: VehicleItem | null;
  duration_minutes?: number;
  distance_km?: number;
  total_cost?: number;
  earned_green_points?: number;
  auto_queued_charging?: boolean;
  settlement?: TripSettlement;
}

export interface ChargingSessionItem {
  id: string;
  vehicle_id: string;
  charging_point_id?: string | null;
  user_id?: string | null;
  priority_score: number | string;
  status: ChargingStatus;
  requested_at: string;
  started_at?: string | null;
  ended_at?: string | null;
  start_battery_pct: number;
  target_battery_pct: number;
  energy_kwh: number | string;
  bonus_priority?: number;
  is_vip?: boolean;
  queue_position?: number;
  estimated_wait_min?: number;
  vehicles?: VehicleItem | null;
  charging_points?: { id: string; power_kw: number | string; status: ChargerStatus } | null;
}

export interface TransactionItem {
  id: string;
  reference_type: 'TRIP' | 'CHARGING' | 'TOPUP' | 'INCENTIVE';
  reference_id?: string | null;
  amount: number | string;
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

export interface IncidentItem {
  id: string;
  reported_by: string;
  hub_id: string;
  target_type: IncidentTargetType;
  target_id: string;
  target_label?: string;
  severity: IncidentSeverity;
  description: string;
  status: IncidentStatus;
  created_at: string;
  resolved_at?: string | null;
  hubs?: { id: string; name: string } | null;
  users?: { id: string; full_name: string; phone: string; role: string } | null;
}

export interface RedistributionOrderItem {
  id: string;
  operator_id: string;
  from_hub_id: string;
  to_hub_id: string;
  status: OrderStatus;
  created_at: string;
  completed_at?: string | null;
  hubs_redistribution_orders_from_hub_idTohubs?: { id: string; name: string } | null;
  hubs_redistribution_orders_to_hub_idTohubs?: { id: string; name: string } | null;
  redistribution_items?: Array<{ order_id: string; vehicle_id: string; vehicles?: VehicleItem }>;
}

export interface TelemetryLogItem {
  id: string;
  hub_id: string;
  recorded_at: string;
  occupancy_pct: number | string;
  available_vehicles: number;
  available_chargers: number;
  charging_queue_len: number;
  avg_battery_pct: number | string;
}

export interface OperationsDashboard {
  summary: {
    total_hubs: number;
    total_vehicles: number;
    vehicles_available: number;
    vehicles_in_use: number;
    vehicles_charging: number;
    vehicles_maintenance: number;
    ongoing_trips: number;
    open_incidents: number;
    active_redistributions: number;
  };
  alerts: Array<{
    hub_id: string;
    hub_name: string;
    type: string;
    severity: string;
    message: string;
  }>;
  hubs: Array<{
    hub_id: string;
    name: string;
    hub_type: string;
    status: string;
    health_status: 'NORMAL' | 'OVERLOADED' | 'LOW_FLEET' | 'CHARGING_CONGESTED' | string;
    occupancy_pct: number;
    total_slots?: number;
    available_slots?: number;
    total_vehicles: number;
    available_vehicles: number;
    total_chargers: number;
    available_chargers: number;
    faulty_chargers: number;
    charging_queue_len: number;
    avg_battery_pct: number;
  }>;
  generated_at: string;
}

export interface SimulatorStatus {
  is_running: boolean;
  tick_interval_ms: number;
  speed_multiplier: number;
  random_fault_enabled: boolean;
  tick_count: number;
}

export interface SimulationScenarioItem {
  id?: string;
  scenario_name: string;
  input_parameters: Record<string, unknown>;
  result_metrics: {
    target_hub_name?: string;
    before?: Record<string, number>;
    after?: Record<string, number>;
    service_level_pct?: number;
    impact_level?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | string;
    [key: string]: unknown;
  };
  recommendations: Array<{
    action: string;
    priority?: string;
    source_hub_id?: string;
    source_hub_name?: string;
    target_hub_id?: string;
    target_hub_name?: string;
    suggested_vehicles?: number;
    reason?: string;
    message?: string;
  }>;
  created_at?: string;
}

export interface HeatmapResponse {
  metric: 'departures' | 'arrivals' | 'charging';
  from: string;
  to: string;
  max_value: number;
  matrix: Array<{
    hub_id: string;
    hub_name: string;
    hub_type: string;
    total: number;
    hours: Array<{ hour: number; count: number }>;
  }>;
}

export interface ForecastItem {
  id: string;
  hub_id: string;
  forecast_slot: string;
  predicted_arrivals: number;
  predicted_departures: number;
  predicted_charge_demand: number;
  hubs?: { id: string; name: string; hub_type: string };
}

export interface AnalyticsSummary {
  period_days: number;
  total_trips: number;
  total_charging_sessions: number;
  peak_hour_vn: number;
  peak_hour_trips: number;
  busiest_hub: { hub_id: string; hub_name: string; total: number } | null;
  off_peak_charge_ratio_pct: number;
}
