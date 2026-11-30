import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { tokenStore } from "@/services/api";

/**
 * Subscribes to the platform WebSocket and refreshes affected queries.
 * The token is passed as a query parameter because browsers cannot set
 * custom headers on WebSocket handshakes.
 */
export function useRealtime(enabled: boolean, onStatus?: (connected: boolean) => void) {
  const queryClient = useQueryClient();
  const reconnectTimer = useRef<number | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const closedByEffect = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    closedByEffect.current = false;

    const connect = () => {
      const token = tokenStore.access;
      if (!token) return;
      const protocol = window.location.protocol === "https:" ? "wss" : "ws";
      const socket = new WebSocket(
        `${protocol}://${window.location.host}/ws?token=${encodeURIComponent(token)}`,
      );
      socketRef.current = socket;

      socket.onopen = () => onStatus?.(true);

      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as { event?: string };
          const name = message.event ?? "";
          if (name.startsWith("incident") || name.startsWith("alert")) {
            queryClient.invalidateQueries({ queryKey: ["alerts"] });
            queryClient.invalidateQueries({ queryKey: ["incidents"] });
            queryClient.invalidateQueries({ queryKey: ["dashboard"] });
          } else if (name.startsWith("playbook") || name.startsWith("approval")) {
            queryClient.invalidateQueries({ queryKey: ["playbooks"] });
            queryClient.invalidateQueries({ queryKey: ["approvals"] });
            queryClient.invalidateQueries({ queryKey: ["dashboard"] });
          }
        } catch {
          /* ignore malformed frames */
        }
      };

      socket.onclose = () => {
        onStatus?.(false);
        if (closedByEffect.current) return;
        reconnectTimer.current = window.setTimeout(connect, 5000);
      };
      socket.onerror = () => socket.close();
    };

    connect();

    return () => {
      closedByEffect.current = true;
      if (reconnectTimer.current) window.clearTimeout(reconnectTimer.current);
      socketRef.current?.close();
    };
  }, [enabled, queryClient, onStatus]);
}
