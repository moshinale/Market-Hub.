import { z } from "zod";
import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";

const updateAddressSchema = z.object({
  label: z.string().trim().min(1).max(40).optional(),
  recipientName: z.string().trim().min(2).max(100).optional(),
  streetAddress: z.string().trim().min(5).max(240).optional(),
  city: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(40).optional(),
  isDefault: z.literal(true).optional(),
}).strict().refine((value) => Object.keys(value).length > 0, "Choose an address change.");

function parseId(value: string) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

type AddressRouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: AddressRouteContext) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to edit saved addresses." }, { status: 401 });
  const { id: rawId } = await context.params;
  const id = parseId(rawId);
  if (!id) return Response.json({ error: "A valid address ID is required." }, { status: 400 });
  const body = await request.json().catch(() => null);
  const result = updateAddressSchema.safeParse(body);
  if (!result.success) return Response.json({ error: result.error.issues[0]?.message ?? "Invalid address change." }, { status: 400 });

  const exists = await prisma.address.findFirst({ where: { id, userId: user.id }, select: { id: true } });
  if (!exists) return Response.json({ error: "Saved address not found." }, { status: 404 });

  const address = await prisma.$transaction(async (transaction) => {
    if (result.data.isDefault) {
      await transaction.address.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
    }
    return transaction.address.update({
      where: { id },
      data: { ...result.data, phone: result.data.phone === "" ? null : result.data.phone },
    });
  });
  return Response.json({ address: { ...address, createdAt: address.createdAt.toISOString() } });
}

export async function DELETE(_request: Request, context: AddressRouteContext) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Sign in to remove saved addresses." }, { status: 401 });
  const { id: rawId } = await context.params;
  const id = parseId(rawId);
  if (!id) return Response.json({ error: "A valid address ID is required." }, { status: 400 });

  const result = await prisma.$transaction(async (transaction) => {
    const address = await transaction.address.findFirst({ where: { id, userId: user.id } });
    if (!address) return null;
    await transaction.address.delete({ where: { id } });
    if (address.isDefault) {
      const next = await transaction.address.findFirst({ where: { userId: user.id }, orderBy: { updatedAt: "desc" } });
      if (next) await transaction.address.update({ where: { id: next.id }, data: { isDefault: true } });
    }
    return address;
  });
  if (!result) return Response.json({ error: "Saved address not found." }, { status: 404 });
  return Response.json({ message: "Address removed." });
}
