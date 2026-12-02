import "server-only";
import sharp from "sharp";
import { db, schema } from "../db";

export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

/** Normalizes an image (orientation, size, format) and stores it for a user. */
export async function storeImage(userId: string, input: Buffer, source: string): Promise<{ id: string; url: string; width: number; height: number }> {
  const img = sharp(input, { failOn: "error", limitInputPixels: 80_000_000 }).rotate();
  const meta = await img.metadata();
  if (!meta.format || !["jpeg", "png", "webp", "gif", "avif", "heif", "tiff"].includes(meta.format)) {
    throw new Error("Unsupported image format");
  }
  const resized = img.resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true });
  const hasAlpha = !!meta.hasAlpha && meta.format === "png";
  const out = hasAlpha
    ? await resized.png({ compressionLevel: 9, palette: false }).toBuffer({ resolveWithObject: true })
    : await resized.flatten({ background: "#ffffff" }).jpeg({ quality: 84, mozjpeg: true }).toBuffer({ resolveWithObject: true });
  const [row] = await db
    .insert(schema.assets)
    .values({
      userId,
      mime: hasAlpha ? "image/png" : "image/jpeg",
      data: out.data,
      width: out.info.width,
      height: out.info.height,
      bytes: out.data.length,
      source,
    })
    .returning({ id: schema.assets.id });
  return { id: row.id, url: `/api/assets/${row.id}`, width: out.info.width, height: out.info.height };
}
