import { z } from "zod";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";

const addressSchema = z.object({
  label: z.string().trim().min(1).max(40).default("Home"),
  recipientName: z.string().trim().min(2).max(100),
  streetAddress: z.string().trim().min(5).max(240),
  city: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(40).optional().default(""),
  isDefault: z.boolean().optional().default(false),
});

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
