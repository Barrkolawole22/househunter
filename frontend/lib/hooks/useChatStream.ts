"use client";

import { useEffect, useRef, useState } from "react";
import { API_BASE_URL, getToken } from "@/lib/api-client";

/**
 * Live chat updates over Server-Sent Events.
 *
 * Uses fetch() and reads the stream by hand instead of EventSource, because
 * EventSource can't send an Authorization header, and putting the token in the URL
 * would leak it into server and proxy logs.
 *
 * Calls onEvent("message" | "read") when the other person sends something or reads
 * your messages; the chat page then re-fetches the thread. Reconnects with backoff if
 * the connection drops (mobile networks do this constantly). `live` says whether the
 * stream is currently connected, so the page can poll faster while it isn't.
 */
export function useChatStream(applicationId: string, onEvent: (type: "message" | "read") => void) {
  const [live, setLive] = useState(false);
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    let stopped = false;
    let controller: AbortController | null = null;
    let attempt = 0;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = async () => {
      const token = getToken();
      if (!token || stopped) return;
      controller = new AbortController();
      try {
        const res = await fetch(`${API_BASE_URL}/api/inspections/${applicationId}/stream`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream" },
          signal: controller.signal,
          cache: "no-store",
        });
        if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
        // 401/403 won't fix themselves by retrying.
        setLive(true);
        attempt = 0;
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        while (!stopped) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += value;
          let sep: number;
          while ((sep = buffer.indexOf("\n\n")) !== -1) {
            const block = buffer.slice(0, sep);
            buffer = buffer.slice(sep + 2);
            const eventLine = block.split("\n").find((l) => l.startsWith("event: "));
            const type = eventLine?.slice(7).trim();
            if (type === "message" || type === "read") handler.current(type);
          }
        }
      } catch (err) {
        if (stopped || (err as Error)?.name === "AbortError") return;
        if (/stream (401|403|404)/.test(String((err as Error)?.message))) {
          setLive(false);
          return;
        }
      }
      setLive(false);
      if (stopped) return;
      attempt += 1;
      const delay = Math.min(30_000, 1_000 * 2 ** Math.min(attempt, 5));
      retryTimer = setTimeout(connect, delay);
    };

    connect();
    return () => {
      stopped = true;
      controller?.abort();
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [applicationId]);

  return { live };
}
