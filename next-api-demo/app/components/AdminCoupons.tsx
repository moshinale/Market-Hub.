"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { formatDate } from "@/lib/date-format";
import { formatPrice } from "@/lib/money";

type Coupon = {
  id: number; code: string; type: string; value: number; minimumSubtotal: number;
  maxUses: number | null; usedCount: number; expiresAt: Date | null; isActive: boolean;
};

function getStatus(coupon: Coupon, now: Date) {
  if (!coupon.isActive) return "Off";
  if (coupon.expiresAt && coupon.expiresAt <= now) return "Expired";
  if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) return "Used up";
  return "Active";
}

export default function AdminCoupons({ coupons, now }: { coupons: Coupon[]; now: Date }) {
  const router = useRouter();
  const [type, setType] = useState("percent");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

  async function send(url: string, method: string, body: object, success: string) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setMessage({ text: success, isError: false });
      router.refresh();
      return true;
    } catch (error) {
      setMessage({ text: (error instanceof Error && error.message) || "The coupon could not be saved.", isError: true });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function createCoupon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? "").trim();
    const created = await send("/api/admin/coupons", "POST", {
      code: text("code"), type, value: Number(text("value")), minimumSubtotal: Number(text("minimumSubtotal") || 0),
      maxUses: text("maxUses") ? Number(text("maxUses")) : null, lastDay: text("lastDay") || null,
    }, `Coupon ${text("code").toUpperCase()} is ready to use.`);
    if (created) {
      form.reset();
      setType("percent");
    }
  }

  return (
    <main className="adminProductsPage">
      <div className="adminProductsContainer">
        <section className="adminProductsIntro">
          <div>
            <p className="adminProductsEyebrow">PROMOTIONS</p>
            <h1>Coupons</h1>
            <p>Create discount codes for checkout. Each customer can use a code once.</p>
          </div>
          <div className="adminProductSummary"><strong>{coupons.filter((coupon) => getStatus(coupon, now) === "Active").length}</strong><span>active</span></div>
        </section>
        {message && <p className={`adminProductsMessage ${message.isError ? "isError" : "isSuccess"}`} role={message.isError ? "alert" : "status"}>{message.text}</p>}

        <section className="adminProductEditor">
          <div className="adminProductSectionHeading"><div><p className="adminProductsEyebrow">NEW CODE</p><h2>Create a coupon</h2></div></div>
          <form className="adminProductForm" onSubmit={(event) => void createCoupon(event)}>
            <label>Code<input name="code" required minLength={3} maxLength={20} pattern="[A-Za-z0-9\-]+" placeholder="WELCOME10" autoComplete="off" /></label>
            <label>Discount type<select value={type} onChange={(event) => setType(event.target.value)}><option value="percent">Percentage</option><option value="fixed">Fixed amount</option></select></label>
            <label>{type === "percent" ? "Percent off" : "Amount off ($)"}<input name="value" type="number" required min={type === "percent" ? 1 : 0.01} max={type === "percent" ? 100 : 100000} step={type === "percent" ? 1 : 0.01} /></label>
            <label>Minimum order ($, optional)<input name="minimumSubtotal" type="number" min={0} step={0.01} /></label>
            <label>Total uses allowed (optional)<input name="maxUses" type="number" min={1} step={1} /></label>
            <label>Last day (optional)<input name="lastDay" type="date" /></label>
            <div className="adminProductFormActions"><button type="submit" disabled={busy}>{busy ? "Saving…" : "Create coupon"}</button></div>
          </form>
        </section>

        <section className="adminProductCatalog">
          <div className="adminProductSectionHeading"><div><p className="adminProductsEyebrow">ALL CODES</p><h2>Your coupons <span>{coupons.length}</span></h2></div></div>
          {coupons.length === 0 ? <p className="adminProductEmpty">No coupons yet. Create the first one above.</p> : (
            <div className="adminProductTableWrap">
              <table className="adminProductTable">
                <thead><tr><th>Code</th><th>Discount</th><th>Minimum</th><th>Used</th><th>Last day</th><th>Status</th><th><span className="srOnly">Action</span></th></tr></thead>
                <tbody>{coupons.map((coupon) => {
                  const status = getStatus(coupon, now);
                  return (
                    <tr key={coupon.id}>
                      <td><b>{coupon.code}</b></td>
                      <td>{coupon.type === "percent" ? `${coupon.value}% off` : `${formatPrice(coupon.value)} off`}</td>
                      <td>{coupon.minimumSubtotal > 0 ? formatPrice(coupon.minimumSubtotal) : "None"}</td>
                      <td>{coupon.usedCount}{coupon.maxUses !== null && ` of ${coupon.maxUses}`}</td>
                      <td>{coupon.expiresAt ? formatDate(coupon.expiresAt.getTime() - 1) : "No limit"}</td>
                      <td><span className={`adminStatusBadge ${status === "Active" ? "active" : "archived"}`}>{status}</span></td>
                      <td><div className="adminProductActions"><button type="button" disabled={busy} onClick={() => void send(`/api/admin/coupons/${coupon.id}`, "PATCH", { isActive: !coupon.isActive }, `Coupon ${coupon.code} is now ${coupon.isActive ? "off" : "on"}.`)}>{coupon.isActive ? "Turn off" : "Turn on"}</button></div></td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
