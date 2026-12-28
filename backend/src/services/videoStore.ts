import { isVideoUploadConfigured as isStreamConfigured, uploadVideoBuffer } from "./cloudflareStream.js";
import { saveUpload, usingObjectStorage } from "./fileStorage.js";
import { badRequest } from "../utils/errors.js";

/**
 * Where listing videos go: Cloudflare Stream if its keys are set, otherwise object
 * storage (R2). For R2 files the video's id is its URL.
 */
export const isVideoUploadConfigured = () => isStreamConfigured() || usingObjectStorage();

/** The extension comes from the file's own bytes, so nothing but video reaches the public bucket. */
export function videoExtension(buffer: Buffer): "webm" | "mp4" | "mov" | null {
  if (buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) return "webm";
  if (buffer.toString("latin1", 4, 8) !== "ftyp") return null;
  return buffer.toString("latin1", 8, 10) === "qt" ? "mov" : "mp4";
}

export async function storeVideo(buffer: Buffer, filename: string) {
  if (isStreamConfigured()) return uploadVideoBuffer(buffer, filename);
  const ext = videoExtension(buffer);
  if (!ext) throw badRequest("File must be an MP4, MOV or WebM video");
  const url = await saveUpload("listing-videos", `video.${ext}`, buffer);
  return { streamId: url, url, duration: 0 };
}
