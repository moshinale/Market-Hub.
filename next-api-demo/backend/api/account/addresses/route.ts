import { z } from "zod";
import { addressFields } from "@/shared/address-input";
import { getCurrentUser } from "@/backend/auth/session";
import { prisma } from "@/backend/database/prisma";
import { getSavedAddresses } from "@/backend/services/account";

const addressSchema = z.object({
  ...addressFields,
  label: addressFields.label.default("Home"),
  phone: addressFields.phone.optional().default(""),
  isDefault: z.boolean().optional().default(false),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to see your addresses." }, { status: 401 });
  return Response.json({ addresses: await getSavedAddresses(user.id) });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to save an address." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const result = addressSchema.safeParse(body);
  if (!result.success) {
    return Response.json({ error: result.error.issues[0]?.message ?? "Check the address details." }, { status: 400 });
  }

  const address = await prisma.$transaction(async (transaction) => {
    const count = await transaction.address.count({ where: { userId: user.id } });
    const makeDefault = result.data.isDefault || count === 0;
    if (makeDefault) await transaction.address.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
    return transaction.address.create({
      data: { ...result.data, phone: result.data.phone || null, isDefault: makeDefault, userId: user.id },
    });
  });
  return Response.json({ address: { ...address, createdAt: address.createdAt.toISOString() } }, { status: 201 });
}
