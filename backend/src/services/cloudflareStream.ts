import { env } from "../config/env.js";

/**
 * The v2 frontend uploads the walkthrough video blob straight to our server
 * (POST /api/post/video, multipart) rather than using a direct-upload URL, so we
 * proxy it to Cloudflare Stream server-side. Transcoding is still async on
 * Cloudflare's end — the returned playback URL becomes valid once processing finishes.
 */
/** True when Cloudflare Stream credentials are set, so a video upload can work. */
export function isVideoUploadConfigured(): boolean {
  return Boolean(env.cfAccountId && env.cfStreamToken);
}

export async function uploadVideoBuffer(buffer: Buffer, filename: string) {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(buffer)]), filename);

  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.cfAccountId}/stream`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.cfStreamToken}` },
    body: form,
  });
  if (!res.ok) throw new Error(`Cloudflare Stream upload failed: ${res.status}`);
  const data = (await res.json()) as {
    result: { uid: string; playback?: { hls: string }; duration?: number };
    success: boolean;
  };
  return {
    streamId: data.result.uid,
    url: data.result.playback?.hls ?? `https://videodelivery.net/${data.result.uid}/manifest/video.m3u8`,
    duration: data.result.duration ?? 0,
  };
}

/**
 * Returns a direct-creator-upload URL from Cloudflare Stream. The client uploads the
 * walkthrough video binary straight to Cloudflare — we never touch or store raw video
 * bytes ourselves (doc §12).
 */
export async function createDirectUploadUrl(maxDurationSeconds = 300) {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${env.cfAccountId}/stream/direct_upload`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.cfStreamToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ maxDurationSeconds }),
    }
  );
  if (!res.ok) throw new Error(`Cloudflare Stream direct upload request failed: ${res.status}`);
  const data = (await res.json()) as {
    result: { uploadURL: string; uid: string };
    success: boolean;
  };
  return data.result;
}

export async function getStreamVideoStatus(streamId: string) {
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${env.cfAccountId}/stream/${streamId}`,
    { headers: { Authorization: `Bearer ${env.cfStreamToken}` } }
  );
  if (!res.ok) throw new Error(`Cloudflare Stream status request failed: ${res.status}`);
  const data = (await res.json()) as {
    result: { readyToStream: boolean; duration: number; playback: { hls: string } };
  };
  return data.result;
}

export function formatDurationLabel(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Deletes a video from Cloudflare Stream. A video that's already gone counts as done. */
export async function deleteStreamVideo(streamId: string): Promise<void> {
  if (!isVideoUploadConfigured() || !/^[A-Za-z0-9]+$/.test(streamId)) return;
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${env.cfAccountId}/stream/${streamId}`,
    { method: "DELETE", headers: { Authorization: `Bearer ${env.cfStreamToken}` } }
  );
  if (!res.ok && res.status !== 404) throw new Error(`Cloudflare Stream delete failed: ${res.status}`);
}
