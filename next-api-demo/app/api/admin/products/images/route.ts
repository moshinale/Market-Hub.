import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { requireAdminApi } from "@/lib/admin-api";

export const runtime = "nodejs";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const uploadTypes = [
  { contentType: "image/jpeg", extension: "jpg", matches: (bytes: Buffer) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
  { contentType: "image/png", extension: "png", matches: (bytes: Buffer) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { contentType: "image/webp", extension: "webp", matches: (bytes: Buffer) => bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" },
  { contentType: "image/gif", extension: "gif", matches: (bytes: Buffer) => ["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6)) },
] as const;

function getUploadDirectory() {
  return path.resolve(process.env.PRODUCT_UPLOAD_DIR || "uploads/products");
}

export async function POST(request: Request) {
  // Only administrators can store public product images.
  const denied = await requireAdminApi();
  if (denied) return denied;

  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES + 64 * 1024) {
    return Response.json({ error: "Choose an image smaller than 5 MB." }, { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Choose an image file and try again." }, { status: 400 });
  }

  const image = form.get("image");
  if (!(image instanceof File) || image.size === 0) {
    return Response.json({ error: "Choose an image file to upload." }, { status: 400 });
  }
  if (image.size > MAX_IMAGE_BYTES) {
    return Response.json({ error: "Choose an image smaller than 5 MB." }, { status: 413 });
  }

  const bytes = Buffer.from(await image.arrayBuffer());
  const imageType = uploadTypes.find((type) => type.matches(bytes));
  if (!imageType) {
    return Response.json({ error: "Use a JPEG, PNG, WebP, or GIF image. SVG and other file types are not accepted." }, { status: 415 });
  }

  const filename = `${randomUUID()}.${imageType.extension}`;
  const uploadDirectory = getUploadDirectory();
  try {
    await mkdir(uploadDirectory, { recursive: true });
    await writeFile(path.join(uploadDirectory, filename), bytes, { flag: "wx" });
  } catch (error) {
    console.error("[POST /api/admin/products/images] Could not save product image:", error instanceof Error ? error.message : "unknown error");
    return Response.json({ error: "The image could not be saved. Check the server's upload storage." }, { status: 500 });
  }

  // The database stores this URL; the public image route reads the file from local or mounted storage.
  return Response.json({ url: `/api/product-images/${filename}`, contentType: imageType.contentType }, { status: 201 });
}
