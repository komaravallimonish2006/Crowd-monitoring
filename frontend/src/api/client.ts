import type {
  AlertItem,
  AnalyticsSummary,
  LiveTelemetry,
  RuntimeSettings,
  Zone,
  ZoneCreatePayload,
} from "../types";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) {
        message = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail);
      }
    } catch {
      // ignore non-json body
    }
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getStreamStatus: () => request<LiveTelemetry>("/api/streams/status"),

  uploadVideo: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<LiveTelemetry>("/api/streams/upload", {
      method: "POST",
      body: form,
    });
  },

  startLocalCamera: (cameraIndex = 0) =>
    request<LiveTelemetry>("/api/streams/start-local-camera", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ camera_index: cameraIndex }),
    }),

  startBrowserWebcam: () =>
    request<LiveTelemetry>("/api/streams/start-browser-webcam", {
      method: "POST",
    }),

  startDemo: () =>
    request<LiveTelemetry>("/api/streams/start-demo", {
      method: "POST",
    }),

  stopStream: () =>
    request<LiveTelemetry>("/api/streams/stop", {
      method: "POST",
    }),

  getZones: () => request<Zone[]>("/api/zones"),

  createZone: (payload: ZoneCreatePayload) =>
    request<Zone>("/api/zones", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  updateZone: (id: number, payload: Partial<ZoneCreatePayload>) =>
    request<Zone>(`/api/zones/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  deleteZone: (id: number) =>
    request<{ deleted: boolean; id: number }>(`/api/zones/${id}`, {
      method: "DELETE",
    }),

  getAlerts: (params?: { severity?: string; status?: string; alert_type?: string; limit?: number }) => {
    const search = new URLSearchParams();
    if (params?.severity) search.set("severity", params.severity);
    if (params?.status) search.set("status", params.status);
    if (params?.alert_type) search.set("alert_type", params.alert_type);
    if (params?.limit) search.set("limit", String(params.limit));
    const qs = search.toString();
    return request<AlertItem[]>(`/api/alerts${qs ? `?${qs}` : ""}`);
  },

  updateAlertStatus: (id: number, status: "acknowledged" | "resolved") =>
    request<AlertItem>(`/api/alerts/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    }),

  acknowledgeAllAlerts: () =>
    request<{ updated: number }>("/api/alerts/acknowledge-all", {
      method: "POST",
    }),

  clearAlerts: () =>
    request<{ deleted: number }>("/api/alerts", {
      method: "DELETE",
    }),

  getAnalyticsSummary: (sessionId?: number) => {
    const qs = sessionId ? `?session_id=${sessionId}` : "";
    return request<AnalyticsSummary>(`/api/analytics/summary${qs}`);
  },

  getSettings: () => request<RuntimeSettings>("/api/settings"),

  updateSettings: (patch: Partial<RuntimeSettings>) =>
    request<RuntimeSettings>("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }),
};
