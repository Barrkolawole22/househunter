import { describe, it, expect, vi, beforeEach } from "vitest";
import { mkdir, writeFile, access } from "node:fs/promises";
import path from "node:path";

// Which URLs a listing or draft still references, per test.
let inUse = new Set<string>();
vi.mock("../src/models/Listing.js", () => ({
  ListingModel: { exists: async (q: any) => (q.$or.some((c: any) => inUse.has(Object.values(c)[0] as string)) ? {} : null) },
}));
vi.mock("../src/models/User.js", () => ({ UserModel: { exists: async () => null } }));

const { deleteStoredUpload, UPLOAD_ROOT } = await import("../src/services/fileStorage.js");
const { discardFilesIfUnused, draftFiles } = await import("../src/services/uploadCleanup.js");

const exists = (p: string) => access(p).then(() => true, () => false);
async function makeUpload(name: string) {
  const dir = path.join(UPLOAD_ROOT, "listing-photos");
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), "x");
  return { url: `/uploads/listing-photos/${name}`, file: path.join(dir, name) };
}

beforeEach(() => {
  inUse = new Set();
});

describe("upload cleanup", () => {
  it("deletes a file nothing references any more", async () => {
    const f = await makeUpload(`test-${Date.now()}-a.webp`);
    expect(await discardFilesIfUnused([f.url])).toBe(1);
    expect(await exists(f.file)).toBe(false);
  });

  it("keeps a file a listing still uses", async () => {
    const f = await makeUpload(`test-${Date.now()}-b.webp`);
    inUse.add(f.url);
    expect(await discardFilesIfUnused([f.url])).toBe(0);
    expect(await exists(f.file)).toBe(true);
    await deleteStoredUpload(f.url);
  });

  it("refuses paths outside the upload folders it owns", async () => {
    expect(await deleteStoredUpload("/uploads/avatars/me.webp")).toBe(false);
    expect(await deleteStoredUpload("/uploads/listing-photos/../../.env")).toBe(false);
    expect(await deleteStoredUpload("https://evil.example/listing-photos/x.webp")).toBe(false);
  });

  it("collects every file a draft holds", () => {
    const d = draftFiles({ photos: ["/a", "/b"], tenancyAgreement: { url: "/t" }, video: { streamId: "abc" } });
    expect(d).toEqual({ urls: ["/a", "/b", "/t"], streamId: "abc" });
    expect(draftFiles(undefined)).toEqual({ urls: [], streamId: undefined });
  });
});
