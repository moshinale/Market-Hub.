import { requireAdminApi } from "@/lib/admin-api";
import { importSampleCatalogIfEmpty } from "@/lib/sample-catalog";

export const runtime = "nodejs";

export async function POST() {
  const denied = await requireAdminApi();
  if (denied) return denied;

  try {
    const imported = await importSampleCatalogIfEmpty();
    if (imported === null) {
      return Response.json(
        { error: "Sample products can only be imported into an empty catalog." },
        { status: 409 }
      );
    }
    return Response.json({ imported });
  } catch (error) {
    console.error("[POST /api/admin/products/import-samples] Failed to import sample catalog:", error);
    return Response.json(
      { error: "Could not import sample products. Check the server connection and try again." },
      { status: 502 }
    );
  }
}
