export type Point = [number, number];

export type RiskLevel = "normal" | "warning" | "critical";

export interface Zone {
  id: number;
  name: string;
  points: Point[];
  color: string;
  warning_threshold: number;
  critical_threshold: number;
  enabled: boolean;
  created_at: string;
}

export interface ZoneCreatePayload {
  name: string;
  points: Point[];
  color: string;
  warning_threshold: number;
  critical_threshold: number;
  enabled: boolean;
}

export interface ZoneMetric {
  zone_id: number;
  zone_name: string;
  color: string;
  count: number;
  warning_threshold: number;
  critical_threshold: number;
  occupancy_pct: number;
  status: RiskLevel;
}

export interface AlertItem {
  id: number;
  session_id: number | null;
  zone_id: number | null;
  zone_name: string | null;
  alert_type: string;
  severity: "warning" | "critical";
  message: string;
  metric_value: number;
  threshold_value: number;
  status: "active" | "acknowledged" | "resolved";
  snapshot_url: string | null;
  created_at: string;
  acknowledged_at?: string | null;
}

export interface LiveTelemetry {
  active: boolean;
  source_type: string;
  source_name: string;
  session_id: number | null;
  fps: number;
  total_count: number;
  surge_index: number;
  avg_speed: number;
  directional_chaos: number;
  risk_level: RiskLevel;
  frame_width: number;
  frame_height: number;
  zones: ZoneMetric[];
  new_alerts: AlertItem[];
  error: string | null;
  timestamp: string;
}

export interface RuntimeSettings {
  model_name: string;
  confidence_threshold: number;
  inference_width: number;
  frame_skip: number;
  target_fps: number;
  heatmap_decay: number;
  heatmap_radius: number;
  surge_threshold: number;
  bottleneck_speed_threshold: number;
  sustain_seconds: number;
  cooldown_seconds: number;
  show_boxes: boolean;
  show_ids: boolean;
  show_zones: boolean;
  show_heatmap: boolean;
  privacy_blur: boolean;
  sound_alerts: boolean;
}

export interface SessionInfo {
  id: number;
  source_type: string;
  source_name: string;
  started_at: string;
  ended_at: string | null;
  peak_count: number;
  avg_count: number;
  peak_surge: number;
  total_frames: number;
}

export interface TelemetryPoint {
  timestamp: string;
  total_count: number;
  surge_index: number;
  avg_speed: number;
  zone_counts: Record<string, number>;
}

export interface AnalyticsSummary {
  active_session: SessionInfo | null;
  recent_sessions: SessionInfo[];
  total_alerts: number;
  active_alerts: number;
  critical_alerts: number;
  telemetry: TelemetryPoint[];
}
