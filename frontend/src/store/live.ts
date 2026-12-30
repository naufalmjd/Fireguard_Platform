import { create } from "zustand";
import type { QueryClient } from "@tanstack/react-query";
import { WS_URL } from "@/lib/api";
import { playAlertChime } from "@/lib/sound";
import { useUi } from "@/store/ui";
import type { LogItem } from "@/types";

/** WebSocket state. "open" is set only after the server has answered. */
interface Live { status: "connecting" | "open" | "closed"; lastMessage: string | null; clients: number | null; lastLog: LogItem | null }
export const useLive = create<Live>(() => ({ status: "connecting", lastMessage: null, clients: null, lastLog: null }));

let started = false;
export function startLive(client: QueryClient) {
  if (started) return;
  started = true;
  let wait = 1000;
  const open = () => {
    const ws = new WebSocket(WS_URL);
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      wait = 1000;
      useLive.setState({ status: "open", lastMessage: new Date().toISOString() });
      const sound = useUi.getState().soundAlerts;
      if (m.type === "clients") useLive.setState({ clients: m.data.count });
      if (m.type === "log") {
        useLive.setState({ lastLog: m.data });
        client.invalidateQueries({ queryKey: ["logs"] });
        if (m.data?.severity === "error" && sound !== "off") playAlertChime("error");
        else if (m.data?.severity === "warning" && sound === "all") playAlertChime("event");
      }
      if (m.type === "ingestion") client.invalidateQueries({ queryKey: ["services"] });
      if (m.type === "prediction") client.invalidateQueries({ queryKey: ["prediction-history"] });
      if (m.type === "data") {
        const keys = m.data.kind === "sources" ? ["sources", "overview"] : ["overview", "hotspots", "points", "stats", "clusters", "services"];
        keys.forEach((k) => client.invalidateQueries({ queryKey: [k] }));
        if (sound === "all") playAlertChime("event");
      }
    };
    ws.onclose = () => { useLive.setState({ status: "closed" }); setTimeout(open, wait); wait = Math.min(wait * 2, 30000); };
  };
  open();
}
