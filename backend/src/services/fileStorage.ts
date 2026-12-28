import { randomUUID } from "node:crypto";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import path from "node:path";
import type { Readable } from "node:stream";
import sharp from "sharp";
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { env } from "../config/env.js";
import { badRequest } from "../utils/errors.js";

const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");

/**
 * Upload subdirectories that hold personal documents. They are never given a public
 * URL in any storage mode: the stored URL stays /uploads/<dir>/<file> and every read
 * goes through plugins/privateUploads.ts's access check first.
 */
export const PRIVATE_DIRS = new Set(["tenancy-agreements", "dispute-evidence"]);

/**
 * Re-encoding presets for images people look at in the app. Phone photos arrive as
 * 3-8 MB JPEGs carrying EXIF metadata, often including the GPS position the photo was
 * taken at. For an avatar or a listing photo that is a privacy leak (a home address)
 * and a page-weight problem on mobile data, so both get resized, re-encoded to WebP
 * and stripped of all metadata. sharp drops metadata unless told to keep it.
 *
 * Deliberately NOT applied to tenancy agreements or dispute evidence: those are
 * documents where fidelity matters, and evidence metadata (when a photo was taken)
 * can be exactly what settles a dispute. They are private anyway.
 */
const IMAGE_PRESETS: Record<string, { maxSize: number; square?: boolean; quality: number }> = {
  avatars: { maxSize: 512, square: true, quality: 82 },
  "listing-photos": { maxSize: 1600, quality: 80 },
};

let s3: S3Client | null = null;
function s3Client(): S3Client {
  if (!s3) {
    s3 = new S3Client({
      region: env.s3Region,
      endpoint: env.s3Endpoint || undefined,
      credentials: { accessKeyId: env.s3AccessKeyId, secretAccessKey: env.s3SecretAccessKey },
      // R2 and most non-AWS providers want path-style addressing.
      forcePathStyle: Boolean(env.s3Endpoint),
    });
  }
  return s3;
}

export function usingObjectStorage(): boolean {
  return env.storageDriver === "s3";
}

/** Fails fast at boot rather than on a user's first upload. */
export function assertStorageConfigured() {
  if (!usingObjectStorage()) return;
  const missing = [
    ["S3_BUCKET", env.s3Bucket],
    ["S3_ACCESS_KEY_ID", env.s3AccessKeyId],
    ["S3_SECRET_ACCESS_KEY", env.s3SecretAccessKey],
    ["S3_PUBLIC_BASE_URL", env.s3PublicBaseUrl],
  ]
    .filter(([, v]) => !v)
    .map(([k]) => k);
  if (missing.length) {
    throw new Error(`STORAGE_DRIVER=s3 but these are not set: ${missing.join(", ")}`);
  }
}

function safeBaseName(filename: string): string {
  return filename.replace(/[^a-zA-Z0-9._-]/g, "_");
}

/** Resize, re-encode and strip metadata for the subdirs that have a preset. */
export async function processImage(
  subdir: string,
  filename: string,
  buffer: Buffer
): Promise<{ buffer: Buffer; filename: string; contentType?: string }> {
  const preset = IMAGE_PRESETS[subdir];
  if (!preset) return { buffer, filename };
  const pipeline = sharp(buffer, { failOn: "error" }).rotate(); // honour EXIF orientation before it is dropped
  const resized = preset.square
    ? pipeline.resize(preset.maxSize, preset.maxSize, { fit: "cover" })
    : pipeline.resize(preset.maxSize, preset.maxSize, { fit: "inside", withoutEnlargement: true });
  const out = await resized.webp({ quality: preset.quality }).toBuffer();
  const stem = safeBaseName(filename).replace(/\.[^.]+$/, "") || "image";
  return { buffer: out, filename: `${stem}.webp`, contentType: "image/webp" };
}

function contentTypeFor(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  return (
    {
      ".webp": "image/webp",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".png": "image/png",
      ".pdf": "application/pdf",
      ".mp4": "video/mp4",
      ".mov": "video/quicktime",
      ".webm": "video/webm",
    }[ext] ?? "application/octet-stream"
  );
}

/**
 * Saves an upload and returns the URL to store. Same signature as before, so no call
 * site changes:
 *  - local: written under uploads/<subdir>/, URL /uploads/<subdir>/<file> (unchanged)
 *  - s3, public subdir: object at <subdir>/<file>, URL S3_PUBLIC_BASE_URL/<subdir>/<file>
 *  - s3, private subdir: object at private/<subdir>/<file>, URL /uploads/<subdir>/<file>
 *    so the access check in plugins/privateUploads.ts keeps matching it
 */
export async function saveUpload(subdir: string, filename: string, buffer: Buffer): Promise<string> {
  let processed: Awaited<ReturnType<typeof processImage>>;
  try {
    processed = await processImage(subdir, filename, buffer);
  } catch {
    // Passed the magic-byte check but sharp can't decode it (truncated or corrupt).
    throw badRequest("That image couldn't be read. Try another photo.");
  }
  const safeName = `${randomUUID()}-${safeBaseName(processed.filename)}`;

  if (!usingObjectStorage()) {
    const dir = path.join(UPLOAD_ROOT, subdir);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, safeName), processed.buffer);
    return `/uploads/${subdir}/${safeName}`;
  }

  const isPrivate = PRIVATE_DIRS.has(subdir);
  const key = isPrivate ? `private/${subdir}/${safeName}` : `${subdir}/${safeName}`;
  await s3Client().send(
    new PutObjectCommand({
      Bucket: env.s3Bucket,
      Key: key,
      Body: processed.buffer,
      ContentType: processed.contentType ?? contentTypeFor(safeName),
      CacheControl: isPrivate ? "private, no-store" : "public, max-age=31536000, immutable",
    })
  );
  return isPrivate ? `/uploads/${subdir}/${safeName}` : `${env.s3PublicBaseUrl}/${key}`;
}

/**
 * Reads a private file for streaming back through the API (s3 mode). Falls back to
 * local disk so files uploaded before the switch to s3 keep working.
 */
export async function readPrivateUpload(
  subdir: string,
  file: string
): Promise<{ body: Readable | Buffer; contentType: string } | null> {
  if (!PRIVATE_DIRS.has(subdir) || !/^[A-Za-z0-9._-]+$/.test(file)) return null;
  if (usingObjectStorage()) {
    try {
      const res = await s3Client().send(
        new GetObjectCommand({ Bucket: env.s3Bucket, Key: `private/${subdir}/${file}` })
      );
      if (res.Body) {
        return { body: res.Body as Readable, contentType: res.ContentType ?? contentTypeFor(file) };
      }
    } catch (err: any) {
      if (err?.name !== "NoSuchKey" && err?.$metadata?.httpStatusCode !== 404) throw err;
    }
  }
  try {
    const body = await readFile(path.join(UPLOAD_ROOT, subdir, file));
    return { body, contentType: contentTypeFor(file) };
  } catch {
    return null;
  }
}

/**
 * Deletes a file saveUpload() stored, given the URL it returned. Works for both
 * storage modes, and for local files left over from before a switch to s3. Only
 * touches the upload folders this app writes to; anything else is ignored.
 * Returns true if something was deleted.
 */
const DELETABLE_DIRS = new Set(["listing-photos", "listing-videos", "tenancy-agreements"]);
export async function deleteStoredUpload(url: string): Promise<boolean> {
  let subdir: string | undefined;
  let file: string | undefined;
  const local = /^\/uploads\/([a-z-]+)\/([A-Za-z0-9._-]+)$/.exec(url);
  if (local) {
    [, subdir, file] = local;
  } else if (env.s3PublicBaseUrl && url.startsWith(`${env.s3PublicBaseUrl}/`)) {
    const m = /^([a-z-]+)\/([A-Za-z0-9._-]+)$/.exec(url.slice(env.s3PublicBaseUrl.length + 1));
    if (m) [, subdir, file] = m;
  }
  if (!subdir || !file || !DELETABLE_DIRS.has(subdir)) return false;

  let deleted = false;
  if (usingObjectStorage()) {
    const key = PRIVATE_DIRS.has(subdir) ? `private/${subdir}/${file}` : `${subdir}/${file}`;
    await s3Client().send(new DeleteObjectCommand({ Bucket: env.s3Bucket, Key: key }));
    deleted = true;
  }
  try {
    await unlink(path.join(UPLOAD_ROOT, subdir, file));
    deleted = true;
  } catch (err: any) {
    if (err?.code !== "ENOENT") throw err;
  }
  return deleted;
}

export { UPLOAD_ROOT };
