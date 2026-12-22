"use client";

import { revalidateLogic } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import DataTable, { columnsFor, useLocalTable } from "@/frontend/components/DataTable";
import { focusFirstError, useAppForm } from "@/frontend/components/form";
import type { Notice } from "@/frontend/components/ProductForm";
import { apiRequest } from "@/frontend/data/api-client";
import { couponInputSchema } from "@/shared/coupon-input";
import type { AdminCoupon } from "@/backend/services/coupons";
import { formatDate } from "@/shared/date-format";
import { getFieldErrors, toNumber, toOptionalNumber } from "@/frontend/utils/form-errors";
import { formatPrice } from "@/shared/money";
import { couponsQuery } from "@/frontend/data/queries";

const column = columnsFor<AdminCoupon>();
const columns = [
  column.accessor("code", { header: "Code", sortFn: "text", cell: ({ getValue }) => <b>{getValue()}</b> }),
  column.accessor("value", { header: "Discount", enableSorting: false, cell: ({ row: { original: coupon } }) => coupon.type === "percent" ? `${coupon.value}% off` : `${formatPrice(coupon.value)} off` }),
  column.accessor("minimumSubtotal", { header: "Minimum", cell: ({ getValue }) => getValue() > 0 ? formatPrice(getValue()) : "None" }),
  column.accessor("usedCount", { header: "Used", cell: ({ row: { original: coupon } }) => `${coupon.usedCount}${coupon.maxUses === null ? "" : ` of ${coupon.maxUses}`}` }),
  column.accessor((coupon) => coupon.lastDay ?? undefined, { id: "lastDay", header: "Last day", sortFn: "text", sortUndefined: "last", cell: ({ getValue }) => { const day = getValue(); return day ? formatDate(day) : "No limit"; } }),
  column.accessor("status", { header: "Status", sortFn: "text", cell: ({ getValue }) => <span className={`adminStatusBadge ${getValue() === "Active" ? "active" : "archived"}`}>{getValue()}</span> }),
];
const noCoupons: AdminCoupon[] = [];

const emptyCoupon = { code: "", type: "percent", value: "", minimumSubtotal: "", maxUses: "", lastDay: "" };
// Turn the text boxes into what the API expects. Empty optional boxes are left out.
const toPayload = (values: typeof emptyCoupon) => ({
  code: values.code,
  type: values.type,
  value: toNumber(values.value),
  minimumSubtotal: toOptionalNumber(values.minimumSubtotal),
  maxUses: toOptionalNumber(values.maxUses),
  lastDay: values.lastDay || undefined,
});

export default function AdminCoupons() {
  const queryClient = useQueryClient();
  const { data: coupons = noCoupons, error } = useQuery(couponsQuery);
  const [notice, setNotice] = useState<Notice | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const table = useLocalTable({ data: coupons, columns });

  const create = useMutation({
    mutationFn: (payload: ReturnType<typeof toPayload>) => apiRequest<{ coupon: { code: string } }>("/api/admin/coupons", { method: "POST", body: payload }),
    onMutate: () => setNotice(null),
    onError: (problem) => setNotice({ text: problem.message, isError: true }),
    onSuccess: async ({ coupon }) => {
      await queryClient.invalidateQueries(couponsQuery);
      setNotice({ text: `Coupon ${coupon.code} is ready to use.`, isError: false });
    },
  });
  const toggle = useMutation({
    mutationFn: (coupon: AdminCoupon) => apiRequest(`/api/admin/coupons/${coupon.id}`, { method: "PATCH", body: { isActive: !coupon.isActive } }),
    onMutate: () => setNotice(null),
    onError: (problem) => setNotice({ text: problem.message, isError: true }),
    onSuccess: async (_result, coupon) => {
      await queryClient.invalidateQueries(couponsQuery);
      setNotice({ text: `Coupon ${coupon.code} is now ${coupon.isActive ? "off" : "on"}.`, isError: false });
    },
  });

  const form = useAppForm({
    defaultValues: emptyCoupon,
    // Check on submit first, then again on every change, so nobody sees errors while still typing.
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ({ value }) => getFieldErrors(couponInputSchema, toPayload(value)) },
    onSubmitInvalid: () => focusFirstError(formRef.current),
    onSubmit: async ({ value, formApi }) => {
      const created = await create.mutateAsync(toPayload(value)).catch(() => null);
      if (created) formApi.reset();
    },
  });

  return (
    <main className="adminProductsPage">
      <div className="adminProductsContainer">
        <section className="adminProductsIntro">
          <div>
            <p className="adminProductsEyebrow">PROMOTIONS</p>
            <h1>Coupons</h1>
            <p>Create discount codes for checkout. Each customer can use a code once.</p>
          </div>
          <div className="adminProductSummary"><strong>{coupons.filter((coupon) => coupon.status === "Active").length}</strong><span>active</span></div>
        </section>
        {notice && <p className={`adminProductsMessage ${notice.isError ? "isError" : "isSuccess"}`} role={notice.isError ? "alert" : "status"}>{notice.text}</p>}
        {error && !notice && <p className="adminProductsMessage isError" role="alert">{error.message}</p>}

        <section className="adminProductEditor">
          <div className="adminProductSectionHeading"><div><p className="adminProductsEyebrow">NEW CODE</p><h2>Create a coupon</h2></div></div>
          <form className="adminProductForm" ref={formRef} noValidate onSubmit={(event) => { event.preventDefault(); void form.handleSubmit(); }}>
            <form.AppField name="code">{(field) => <field.TextField label="Code" maxLength={20} placeholder="WELCOME10" autoComplete="off" />}</form.AppField>
            <form.AppField name="type">{(field) => <field.SelectField label="Discount type"><option value="percent">Percentage</option><option value="fixed">Fixed amount</option></field.SelectField>}</form.AppField>
            <form.Subscribe selector={(state) => state.values.type}>{(type) => (
              <form.AppField name="value">{(field) => <field.TextField label={type === "percent" ? "Percent off" : "Amount off ($)"} type="number" min={0} step={type === "percent" ? 1 : 0.01} />}</form.AppField>
            )}</form.Subscribe>
            <form.AppField name="minimumSubtotal">{(field) => <field.TextField label="Minimum order ($, optional)" type="number" min={0} step={0.01} />}</form.AppField>
            <form.AppField name="maxUses">{(field) => <field.TextField label="Total uses allowed (optional)" type="number" min={1} step={1} />}</form.AppField>
            <form.AppField name="lastDay">{(field) => <field.TextField label="Last day (optional)" type="date" />}</form.AppField>
            <div className="adminProductFormActions"><button type="submit" disabled={create.isPending}>{create.isPending ? "Saving…" : "Create coupon"}</button></div>
          </form>
        </section>

        <section className="adminProductCatalog">
          <div className="adminProductSectionHeading"><div><p className="adminProductsEyebrow">ALL CODES</p><h2>Your coupons <span>{coupons.length}</span></h2></div></div>
          {coupons.length === 0
            ? <p className="adminProductEmpty">No coupons yet. Create the first one above.</p>
            : <DataTable table={table} actionsLabel={<span className="srOnly">Action</span>} renderActions={(coupon) => (
              <div className="adminProductActions"><button type="button" disabled={toggle.isPending} onClick={() => toggle.mutate(coupon)}>{coupon.isActive ? "Turn off" : "Turn on"}</button></div>
            )} />}
        </section>
      </div>
    </main>
  );
}
