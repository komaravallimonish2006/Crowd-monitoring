import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import type { AlertItem, LiveTelemetry, RuntimeSettings } from "../types";
import { playAlertTone } from "../utils/sound";

interface LiveStreamContextValue {
  telemetry: LiveTelemetry;
  frameDataUrl: string | null;
  wsConnected: boolean;
  settings: RuntimeSettings | null;
  recentAlerts: AlertItem[];
  activeAlertCount: number;
  toasts: AlertItem[];
  webcamError: string | null;
  dismissToast: (id: number) => void;
  refreshAlerts: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  updateSettingsPatch: (patch: Partial<RuntimeSettings>) => Promise<void>;
  startBrowserWebcamFlow: () => Promise<void>;
  stopCurrentStream: () => Promise<void>;
  acknowledgeAlert: (id: number) => Promise<void>;
}

const DEFAULT_TELEMETRY: LiveTelemetry = {
  active: false,
  source_type: "idle",
  source_name: "No active source",
  session_id: null,
  fps: 0,
  total_count: 0,
  surge_index: 0,
  avg_speed: 0,
  directional_chaos: 0,
  risk_level: "normal",
  frame_width: 0,
  frame_height: 0,
  zones: [],
  new_alerts: [],
  error: null,
  timestamp: new Date().toISOString(),
};

const LiveStreamContext = createContext<LiveStreamContextValue | null>(null);

export function LiveStreamProvider({ children }: { children: React.ReactNode }) {
  const [telemetry, setTelemetry] = useState<LiveTelemetry>(DEFAULT_TELEMETRY);
  const [frameDataUrl, setFrameDataUrl] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [settings, setSettings] = useState<RuntimeSettings | null>(null);
  const [recentAlerts, setRecentAlerts] = useState<AlertItem[]>([]);
  const [activeAlertCount, setActiveAlertCount] = useState(0);
  const [toasts, setToasts] = useState<AlertItem[]>([]);
  const [webcamError, setWebcamError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const settingsRef = useRef<RuntimeSettings | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const webcamTimerRef = useRef<number | null>(null);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const stopBrowserCapture = useCallback(() => {
    if (webcamTimerRef.current !== null) {
      window.clearInterval(webcamTimerRef.current);
      webcamTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const refreshAlerts = useCallback(async () => {
    try {
      const rows = await api.getAlerts({ limit: 30 });
      setRecentAlerts(rows);
      setActiveAlertCount(rows.filter((a) => a.status === "active").length);
    } catch {
      // ignore transient startup errors
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const cfg = await api.getSettings();
      setSettings(cfg);
    } catch {
      // ignore transient errors
    }
  }, []);

  useEffect(() => {
    void refreshSettings();
    void refreshAlerts();
  }, [refreshSettings, refreshAlerts]);

  useEffect(() => {
    let disposed = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${protocol}//${window.location.host}/ws/live`;
      const socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        if (!disposed) setWsConnected(true);
      };

      socket.onclose = () => {
        if (!disposed) {
          setWsConnected(false);
          reconnectTimer = window.setTimeout(connect, 1500);
        }
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            type: string;
            data?: LiveTelemetry;
            frame_b64?: string;
          };
          if (msg.type === "telemetry" && msg.data) {
            setTelemetry(msg.data);
            if (!msg.data.active || msg.data.source_type !== "browser_webcam") {
              // Ensure webcam stream stops if backend stopped or switched source
              if (mediaStreamRef.current && msg.data.source_type !== "browser_webcam") {
                stopBrowserCapture();
              }
            }
            if (!msg.data.active) {
              setFrameDataUrl(null);
            } else if (msg.frame_b64) {
              setFrameDataUrl(`data:image/jpeg;base64,${msg.frame_b64}`);
            }

            if (msg.data.new_alerts && msg.data.new_alerts.length > 0) {
              const incoming = msg.data.new_alerts;
              setRecentAlerts((prev) => [...incoming, ...prev].slice(0, 50));
              setActiveAlertCount((c) => c + incoming.length);
              setToasts((prev) => [...incoming, ...prev].slice(0, 2));
              for (const item of incoming) {
                window.setTimeout(() => {
                  setToasts((prev) => prev.filter((t) => t.id !== item.id));
                }, 5000);
              }
              if (settingsRef.current?.sound_alerts) {
                const hasCrit = incoming.some((a) => a.severity === "critical");
                playAlertTone(hasCrit ? "critical" : "warning");
              }
            }
          }
        } catch {
          // ignore malformed messages
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      stopBrowserCapture();
      wsRef.current?.close();
    };
  }, [stopBrowserCapture]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const updateSettingsPatch = useCallback(async (patch: Partial<RuntimeSettings>) => {
    const updated = await api.updateSettings(patch);
    setSettings(updated);
  }, []);

  const startBrowserWebcamFlow = useCallback(async () => {
    setWebcamError(null);
    stopBrowserCapture();

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Browser webcam capture is not supported in this context.");
    }

    const media = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 960 }, height: { ideal: 540 } },
      audio: false,
    });
    mediaStreamRef.current = media;
    await api.startBrowserWebcam();

    const video = document.createElement("video");
    video.srcObject = media;
    video.muted = true;
    video.playsInline = true;
    await video.play();

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");

    webcamTimerRef.current = window.setInterval(() => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN || video.videoWidth === 0 || !ctx) {
        return;
      }
      const targetW = Math.min(960, video.videoWidth);
      const targetH = Math.round((video.videoHeight / video.videoWidth) * targetW);
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.drawImage(video, 0, 0, targetW, targetH);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
      ws.send(JSON.stringify({ type: "webcam_frame", image_b64: dataUrl }));
    }, 90);
  }, [stopBrowserCapture]);

  const stopCurrentStream = useCallback(async () => {
    stopBrowserCapture();
    const res = await api.stopStream();
    setTelemetry(res);
    setFrameDataUrl(null);
    setToasts([]);
  }, [stopBrowserCapture]);

  const acknowledgeAlert = useCallback(
    async (id: number) => {
      await api.updateAlertStatus(id, "acknowledged");
      setToasts((prev) => prev.filter((t) => t.id !== id));
      await refreshAlerts();
    },
    [refreshAlerts],
  );

  return (
    <LiveStreamContext.Provider
      value={{
        telemetry,
        frameDataUrl,
        wsConnected,
        settings,
        recentAlerts,
        activeAlertCount,
        toasts,
        webcamError,
        dismissToast,
        refreshAlerts,
        refreshSettings,
        updateSettingsPatch,
        startBrowserWebcamFlow,
        stopCurrentStream,
        acknowledgeAlert,
      }}
    >
      {children}
    </LiveStreamContext.Provider>
  );
}

export function useLiveStream(): LiveStreamContextValue {
  const ctx = useContext(LiveStreamContext);
  if (!ctx) {
    throw new Error("useLiveStream must be used inside LiveStreamProvider");
  }
  return ctx;
}
