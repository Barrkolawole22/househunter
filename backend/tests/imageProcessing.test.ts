import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { processImage } from "../src/services/fileStorage.js";

async function phonePhoto(width: number, height: number) {
  // A JPEG carrying EXIF, like a real phone photo (which would include GPS).
  return sharp({ create: { width, height, channels: 3, background: { r: 200, g: 180, b: 150 } } })
    .jpeg()
    .withMetadata({ exif: { IFD0: { Make: "PhoneCo", Model: "Camera 1" } } })
    .toBuffer();
}

describe("processImage", () => {
  it("listing photos: shrinks to fit 1600px, converts to WebP, drops metadata", async () => {
    const input = await phonePhoto(4000, 3000);
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const out = await processImage("listing-photos", "IMG_1234.JPG", input);
    const meta = await sharp(out.buffer).metadata();
    expect(meta.format).toBe("webp");
    expect(Math.max(meta.width!, meta.height!)).toBe(1600);
    expect(meta.exif).toBeUndefined();
    expect(out.filename).toBe("IMG_1234.webp");
    expect(out.buffer.length).toBeLessThan(input.length);
  });

  it("does not enlarge small listing photos", async () => {
    const out = await processImage("listing-photos", "small.png", await phonePhoto(800, 600));
    const meta = await sharp(out.buffer).metadata();
    expect(meta.width).toBe(800);
  });

  it("avatars: square 512px", async () => {
    const out = await processImage("avatars", "me.jpg", await phonePhoto(3000, 4000));
    const meta = await sharp(out.buffer).metadata();
    expect([meta.width, meta.height]).toEqual([512, 512]);
  });

  it("leaves tenancy agreements and dispute evidence byte-for-byte untouched", async () => {
    const input = await phonePhoto(2000, 1500);
    for (const dir of ["tenancy-agreements", "dispute-evidence"]) {
      const out = await processImage(dir, "doc.jpg", input);
      expect(out.buffer.equals(input)).toBe(true);
      expect(out.filename).toBe("doc.jpg");
    }
  });
});
