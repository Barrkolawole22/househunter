import { apiFetch } from "@/lib/api-client";

/**
 * Browser push: ask permission, subscribe this device with the server's VAPID key,
 * and register the subscription with the API. Works on Android Chrome, desktop
 * browsers, and iPhone/iPad (iOS 16.4+) once the app is added to the home screen.
 */

export type PushState = "unsupported" | "disabled-on-server" | "denied" | "off" | "on";

function supported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function serverKey(): Promise<string | null> {
  const res = await apiFetch<{ enabled: boolean; publicKey: string | null }>("/api/push/public-key");
  return res.enabled ? res.publicKey : null;
}

async function registration() {
  // The service worker is only registered in production builds (ServiceWorkerRegister).
  return navigator.serviceWorker.getRegistration();
}

export async function getPushState(): Promise<PushState> {
  if (!supported()) return "unsupported";
  if (!(await serverKey().catch(() => null))) return "disabled-on-server";
  if (Notification.permission === "denied") return "denied";
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? "on" : "off";
}

export async function enablePush(): Promise<PushState> {
  if (!supported()) return "unsupported";
  const key = await serverKey();
  if (!key) return "disabled-on-server";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const reg = (await registration()) ?? (await navigator.serviceWorker.register("/sw.js"));
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) }));
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await apiFetch("/api/push/subscribe", { method: "POST", body: { endpoint: json.endpoint, keys: json.keys } });
  return "on";
}

export async function disablePush(): Promise<PushState> {
  if (!supported()) return "unsupported";
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await apiFetch("/api/push/unsubscribe", { method: "POST", body: { endpoint: sub.endpoint } }).catch(() => {});
    await sub.unsubscribe();
  }
  return "off";
}
