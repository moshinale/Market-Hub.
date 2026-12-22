"use client";

import { revalidateLogic } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import { useRef } from "react";
import type { ChangeEvent } from "react";
import { focusFirstError, useAppForm } from "@/frontend/components/form";
import { adminProductInputSchema } from "@/shared/admin-product-input";
import { apiRequest } from "@/frontend/data/api-client";
import { getFieldErrors, toNumber } from "@/frontend/utils/form-errors";
import { shouldOptimizeProductImage } from "@/frontend/utils/image-optimization";
import { adminProductsQuery } from "@/frontend/data/queries";
import type { Product } from "@/shared/types/product";

export type Notice = { text: string; isError: boolean };

function getFormValues(product: Product | null) {
  return {
    title: product?.title ?? "",
    description: product?.description ?? "",
    category: product?.category ?? "",
    brand: product?.brand ?? "",
    sku: product?.sku ?? "",
    price: product ? String(product.price) : "",
    discountPercentage: String(product?.discountPercentage ?? 0),
    minimumOrderQuantity: String(product?.minimumOrderQuantity ?? 1),
    thumbnail: product?.thumbnail ?? "",
    imagesText: (product?.images ?? []).join("\n"),
    shippingInformation: product?.shippingInformation ?? "",
    warrantyInformation: product?.warrantyInformation ?? "",
    returnPolicy: product?.returnPolicy ?? "",
    isActive: product?.isActive ?? true,
  };
}

// Turn the text boxes into what the API expects.
function toPayload({ imagesText, ...values }: ReturnType<typeof getFormValues>) {
  return {
    ...values,
    price: toNumber(values.price),
    discountPercentage: toNumber(values.discountPercentage),
    minimumOrderQuantity: toNumber(values.minimumOrderQuantity),
    images: imagesText.split(/\r?\n/).map((url) => url.trim()).filter(Boolean),
  };
}

type ProductFormProps = { product: Product | null; onNotice: (notice: Notice | null) => void; onSaved: () => void };

// The parent gives this form a new key for each product, so it always starts with that product's values.
export default function ProductForm({ product, onNotice, onSaved }: ProductFormProps) {
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);

  const save = useMutation({
    mutationFn: (payload: ReturnType<typeof toPayload>) =>
      apiRequest(product ? `/api/admin/products/${product.id}` : "/api/admin/products", { method: product ? "PATCH" : "POST", body: payload }),
    onMutate: () => onNotice(null),
    onError: (error) => onNotice({ text: error.message, isError: true }),
    onSuccess: async () => {
      await queryClient.invalidateQueries(adminProductsQuery);
      onNotice({ text: product ? "Product changes saved." : "Product added to the catalog.", isError: false });
      onSaved();
    },
  });

  const form = useAppForm({
    defaultValues: getFormValues(product),
    // Check on submit first, then again on every change, so nobody sees errors while still typing.
    validationLogic: revalidateLogic(),
    validators: { onDynamic: ({ value }) => getFieldErrors(adminProductInputSchema, toPayload(value), { images: "imagesText" }) },
    onSubmitInvalid: () => focusFirstError(formRef.current),
    onSubmit: async ({ value }) => { await save.mutateAsync(toPayload(value)).catch(() => undefined); },
  });

  const upload = useMutation({
    mutationFn: (image: File) => {
      const data = new FormData();
      data.append("image", image);
      return apiRequest<{ url: string }>("/api/admin/products/images", { method: "POST", body: data });
    },
    onMutate: () => onNotice(null),
    onError: (error) => onNotice({ text: error.message, isError: true }),
    onSuccess: ({ url }) => {
      form.setFieldValue("thumbnail", url);
      onNotice({ text: "Image uploaded. Save the product to add it to the catalog.", isError: false });
    },
  });

  // Send the selected computer file to the protected server upload route.
  function uploadMainImage(event: ChangeEvent<HTMLInputElement>) {
    const image = event.currentTarget.files?.[0];
    if (image) upload.mutate(image);
    event.currentTarget.value = "";
  }

  const busy = save.isPending || upload.isPending;
  return (
    <form className="adminProductForm" ref={formRef} noValidate onSubmit={(event) => { event.preventDefault(); void form.handleSubmit(); }}>
      <form.AppField name="title">{(field) => <field.TextField label="Product name" maxLength={120} />}</form.AppField>
      <form.AppField name="category">{(field) => <field.TextField label="Category" maxLength={80} placeholder="e.g. beauty" />}</form.AppField>
      <form.AppField name="brand">{(field) => <field.TextField label="Brand" maxLength={100} />}</form.AppField>
      <form.AppField name="sku">{(field) => <field.TextField label={<>SKU <span>Optional, must be unique</span></>} maxLength={64} />}</form.AppField>
      <form.AppField name="price">{(field) => <field.TextField label="Price (USD)" type="number" step="0.01" min="0.01" />}</form.AppField>
      <form.AppField name="discountPercentage">{(field) => <field.TextField label="Discount (%)" type="number" step="0.1" min="0" max="100" />}</form.AppField>
      <form.AppField name="minimumOrderQuantity">{(field) => <field.TextField label="Minimum order quantity" type="number" step="1" min="1" />}</form.AppField>
      <form.AppField name="description">{(field) => <field.TextAreaField className="adminProductWideField" label="Description" maxLength={2000} rows={3} />}</form.AppField>
      <form.Field name="thumbnail">{(field) => {
        const error = field.state.meta.errors.find((message): message is string => typeof message === "string");
        return <>
          <label className="adminProductWideField" htmlFor="product-main-image">Main product image
            <input id="product-main-image" type="file" accept="image/jpeg,image/png,image/webp,image/gif" aria-describedby="product-image-help" aria-invalid={Boolean(error) || undefined} disabled={busy} onChange={uploadMainImage} />
            <small id="product-image-help">Choose a JPEG, PNG, WebP, or GIF image, up to 5 MB. The upload is saved with the store.</small>
            {error && <small className="fieldError" role="alert">{error}</small>}
          </label>
          {field.state.value && <div className="adminProductImagePreview"><span>Current main image</span><Image src={field.state.value} alt="Product image preview" width={88} height={88} unoptimized={!shouldOptimizeProductImage(field.state.value)} /></div>}
        </>;
      }}</form.Field>
      <form.AppField name="imagesText">{(field) => <field.TextAreaField className="adminProductWideField" label={<>Additional image URLs <span>Optional, one HTTPS URL per line</span></>} rows={2} placeholder="https://…" />}</form.AppField>
      <form.AppField name="shippingInformation">{(field) => <field.TextField label="Shipping information" maxLength={300} placeholder="e.g. Ships in 2–3 business days" />}</form.AppField>
      <form.AppField name="returnPolicy">{(field) => <field.TextField label="Return policy" maxLength={300} />}</form.AppField>
      <form.AppField name="warrantyInformation">{(field) => <field.TextField className="adminProductWideField" label="Warranty information" maxLength={300} />}</form.AppField>
      <form.Field name="isActive">{(field) => <label className="adminActiveToggle"><input type="checkbox" checked={field.state.value} onChange={(event) => field.handleChange(event.target.checked)} /><span>Show this product in the customer shop</span></label>}</form.Field>
      <p className="adminProductInventoryNote">New products start with zero stock. Set the quantity on the Inventory page.</p>
      <div className="adminProductFormActions"><button type="submit" disabled={busy}>{upload.isPending ? "Uploading image…" : save.isPending ? "Saving…" : product ? "Save changes" : "Add product"}</button></div>
    </form>
  );
}
