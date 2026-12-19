import { badRequest } from "./errors.js";

/**
 * A-fix: file upload validation (doc §6) — actual content-type verification against
 * the buffer's magic bytes, not just the client-supplied mimetype string (which is
 * trivially spoofable), plus a size ceiling per upload kind.
 */
const MAGIC_BYTES: { prefix: number[]; mime: string }[] = [
  { prefix: [0xff, 0xd8, 0xff], mime: "image/jpeg" },
  { prefix: [0x89, 0x50, 0x4e, 0x47], mime: "image/png" },
  { prefix: [0x25, 0x50, 0x44, 0x46], mime: "application/pdf" },
  { prefix: [0x00, 0x00, 0x00], mime: "video" }, // most MP4/WebM/MOV containers start with a size box
  { prefix: [0x1a, 0x45, 0xdf, 0xa3], mime: "video/webm" },
];

function sniffMime(buffer: Buffer): string | null {
  for (const { prefix, mime } of MAGIC_BYTES) {
    if (buffer.length >= prefix.length && prefix.every((b, i) => buffer[i] === b)) return mime;
  }
  return null;
}

export function validateUpload(
  buffer: Buffer,
  opts: { maxBytes: number; kind: "image" | "document" | "video" }
) {
  if (buffer.length === 0) throw badRequest("Uploaded file is empty");
  if (buffer.length > opts.maxBytes) {
    throw badRequest(`File is too large — max ${Math.round(opts.maxBytes / (1024 * 1024))}MB`);
  }
  const sniffed = sniffMime(buffer);
  if (opts.kind === "image" && sniffed !== "image/jpeg" && sniffed !== "image/png") {
    throw badRequest("File must be a JPEG or PNG image");
  }
  if (opts.kind === "document" && sniffed !== "image/jpeg" && sniffed !== "image/png" && sniffed !== "application/pdf") {
    throw badRequest("File must be a JPEG, PNG, or PDF");
  }
  // Video containers vary too much for reliable magic-byte sniffing beyond WebM/a
  // generic size-box check — size cap is the meaningful guard for that kind.
}
