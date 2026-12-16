import { readFile } from "node:fs/promises";
import path from "node:path";

export const runtime = "nodejs";

const allowedContentTypes: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

function getUploadDirectory() {
  return path.resolve(process.env.PRODUCT_UPLOAD_DIR || "uploads/products");
}

type ImageRouteContext = { params: Promise<{ filename: string }> };

export async function GET(_request: Request, context: ImageRouteContext) {
  const { filename } = await context.params;
  const match = /^([0-9a-f-]{36})\.(jpg|png|webp|gif)$/i.exec(filename);
  if (!match || !allowedContentTypes[match[2].toLowerCase()]) {
    return new Response("Not found", { status: 404 });
  }

  const uploadDirectory = getUploadDirectory();
  const filePath = path.resolve(uploadDirectory, filename);
  if (path.dirname(filePath) !== uploadDirectory) return new Response("Not found", { status: 404 });

  try {
    const bytes = await readFile(filePath);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": allowedContentTypes[match[2].toLowerCase()],
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
