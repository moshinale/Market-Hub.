import bcrypt from "bcryptjs";
import { describe, expect, it, vi } from "vitest";
import { PATCH as changeAccount } from "@/backend/api/account/route";
import { getCurrentUser } from "@/backend/auth/session";
import { prisma } from "@/backend/database/prisma";
import { createUser, jsonRequest } from "./helpers";

vi.mock("@/backend/auth/session", () => ({ getCurrentUser: vi.fn(), requireRole: vi.fn() }));

async function customerWithPassword(password: string) {
  const user = await createUser();
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(password, 4) } });
  vi.mocked(getCurrentUser).mockResolvedValue(user);
  return user;
}

const change = (currentPassword: string, newPassword: string) => changeAccount(jsonRequest("/api/account", "PATCH", { currentPassword, newPassword }));

describe("changing the password", () => {
  it("refuses a new password that is the same as the current one", async () => {
    const user = await customerWithPassword("old-password-1");
    const response = await change("old-password-1", "old-password-1");
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/same password/i);
    // Nothing changed: the old sessions are still valid.
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).sessionVersion).toBe(user.sessionVersion);
  });

  it("does not hint at the current password when it is wrong", async () => {
    await customerWithPassword("old-password-1");
    const response = await change("wrong-password-9", "wrong-password-9");
    expect((await response.json()).error).toMatch(/current password is incorrect/i);
  });

  it("changes the password when it is different", async () => {
    const user = await customerWithPassword("old-password-1");
    const response = await change("old-password-1", "brand-new-pass-2");
    expect(response.status).toBe(200);
    expect((await response.json()).message).toBe("Password successfully changed.");
    const saved = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(await bcrypt.compare("brand-new-pass-2", saved.passwordHash)).toBe(true);
    expect(saved.sessionVersion).toBe(user.sessionVersion + 1);
  });
});
