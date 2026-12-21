"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import type { Product } from "@/types/product";
import { shouldOptimizeProductImage } from "@/lib/image-optimization";
import { MAX_ORDER_QUANTITY } from "@/lib/order-quantity";

type ManagedProduct = Product & { isActive: boolean };
type ProductForm = {
  title: string;
  description: string;
  category: string;
  brand: string;
  sku: string;
  price: string;
  discountPercentage: string;
  minimumOrderQuantity: string;
  thumbnail: string;
  imagesText: string;
  shippingInformation: string;
  warrantyInformation: string;
  returnPolicy: string;
  isActive: boolean;
};

const emptyForm: ProductForm = {
  title: "",
  description: "",
  category: "",
  brand: "",
  sku: "",
  price: "",
  discountPercentage: "0",
  minimumOrderQuantity: "1",
  thumbnail: "",
  imagesText: "",
  shippingInformation: "",
  warrantyInformation: "",
  returnPolicy: "",
  isActive: true,
};

function productToForm(product: ManagedProduct): ProductForm {
  return {
    title: product.title,
    description: product.description,
    category: product.category,
    brand: product.brand ?? "",
    sku: product.sku ?? "",
    price: String(product.price),
    discountPercentage: String(product.discountPercentage),
    minimumOrderQuantity: String(product.minimumOrderQuantity ?? 1),
    thumbnail: product.thumbnail,
    imagesText: (product.images ?? []).join("\n"),
    shippingInformation: product.shippingInformation ?? "",
    warrantyInformation: product.warrantyInformation ?? "",
    returnPolicy: product.returnPolicy ?? "",
    isActive: product.isActive,
  };
}

function formToPayload(form: ProductForm) {
  const { imagesText, ...fields } = form;
  return {
    ...fields,
    price: Number(form.price),
    discountPercentage: Number(form.discountPercentage),
    minimumOrderQuantity: Number(form.minimumOrderQuantity),
    images: imagesText.split(/\r?\n/).map((url) => url.trim()).filter(Boolean),
  };
}

export default function AdminProducts({ initialProducts }: { initialProducts: ManagedProduct[] }) {
  const [products, setProducts] = useState(initialProducts);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [archiveTarget, setArchiveTarget] = useState<ManagedProduct | null>(null);
  const [archiveError, setArchiveError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);

  const archiveDialogRef = useRef<HTMLElement>(null);
  const archiveCancelButtonRef = useRef<HTMLButtonElement>(null);
  const archiveTriggerRef = useRef<HTMLElement | null>(null);
  const archivedHeadingRef = useRef<HTMLHeadingElement>(null);

  const { activeProducts, archivedProducts } = useMemo(() => {
    const query = search.trim().toLowerCase();
    const matchingProducts = products.filter((product) =>
      !query || `${product.title} ${product.category} ${product.sku ?? ""}`.toLowerCase().includes(query)
    );
    return {
      activeProducts: matchingProducts.filter((product) => product.isActive),
      archivedProducts: matchingProducts.filter((product) => !product.isActive),
    };
  }, [products, search]);

  useEffect(() => {
    if (!archiveTarget) return;
    if (busy) archiveDialogRef.current?.focus();
    else archiveCancelButtonRef.current?.focus();

    function handleDialogKeys(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) {
        setArchiveTarget(null);
        window.requestAnimationFrame(() => archiveTriggerRef.current?.focus());
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = Array.from(archiveDialogRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? []);
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleDialogKeys);
    return () => document.removeEventListener("keydown", handleDialogKeys);
  }, [archiveTarget, busy]);

  function resetForm() {
    setForm(emptyForm);
    setEditingId(null);
  }

  // Send the selected computer file to the protected server upload route.
  async function uploadMainImage(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const image = input.files?.[0];
    if (!image) return;

    setUploadingImage(true);
    setMessage("");
    const formData = new FormData();
    formData.append("image", image);
    try {
      const response = await fetch("/api/admin/products/images", { method: "POST", body: formData });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The image could not be uploaded.");
      setForm((current) => ({ ...current, thumbnail: result.url as string }));
      setMessage("Image uploaded. Save the product to add it to the catalog.");
      setMessageIsError(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The image could not be uploaded.");
      setMessageIsError(true);
    } finally {
      setUploadingImage(false);
      input.value = "";
    }
  }

  function startEditing(product: ManagedProduct) {
    setForm(productToForm(product));
    setEditingId(product.id);
    setMessage("");
    document.getElementById("product-editor")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function refreshProducts() {
    const response = await fetch("/api/admin/products", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not refresh products.");
    setProducts(data.products as ManagedProduct[]);
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(editingId ? `/api/admin/products/${editingId}` : "/api/admin/products", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formToPayload(form)),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The product could not be saved.");
      await refreshProducts();
      setMessage(editingId ? "Product changes saved." : "Product added to the catalog.");
      setMessageIsError(false);
      resetForm();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The product could not be saved.");
      setMessageIsError(true);
    } finally {
      setBusy(false);
    }
  }

  function requestArchive(product: ManagedProduct, trigger: HTMLElement) {
    archiveTriggerRef.current = trigger;
    setArchiveError("");
    setArchiveTarget(product);
  }

  function closeArchiveDialog() {
    if (busy) return;
    setArchiveTarget(null);
    window.requestAnimationFrame(() => archiveTriggerRef.current?.focus());
  }

  async function archiveProduct(product: ManagedProduct) {
    setArchiveError("");
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: false }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The product could not be archived.");
      setProducts((current) => current.map((item) => item.id === product.id ? data.product as ManagedProduct : item));
      setArchiveTarget(null);
      window.requestAnimationFrame(() => archivedHeadingRef.current?.focus());
      setMessage("Product archived.");
      setMessageIsError(false);
    } catch (error) {
      setArchiveError(error instanceof Error ? error.message : "The product could not be archived.");
    } finally {
      setBusy(false);
    }
  }

  async function restoreProduct(product: ManagedProduct) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The product could not be restored.");
      setProducts((current) => current.map((item) => item.id === product.id ? data.product as ManagedProduct : item));
      setMessage("Product restored to the shop.");
      setMessageIsError(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The product could not be restored.");
      setMessageIsError(true);
    } finally {
      setBusy(false);
    }
  }

  async function deleteProduct(product: ManagedProduct) {
    if (!window.confirm(`Permanently delete “${product.title}”? Products in order history cannot be deleted. This action cannot be undone.`)) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/products/${product.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The product could not be deleted.");
      setProducts((current) => current.filter((item) => item.id !== product.id));
      if (editingId === product.id) resetForm();
      setMessage("Product deleted.");
      setMessageIsError(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The product could not be deleted.");
      setMessageIsError(true);
    } finally {
      setBusy(false);
    }
  }

  async function importSampleCatalog() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/products/import-samples", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Sample products could not be imported.");
      await refreshProducts();
      setMessage(`${data.imported} sample products imported.`);
      setMessageIsError(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Sample products could not be imported.");
      setMessageIsError(true);
    } finally {
      setBusy(false);
    }
  }

  function renderProductRows(rows: ManagedProduct[]) {
    return rows.map((product) => (
      <tr key={product.id}>
        <td><div className="adminProductIdentity"><Image src={product.thumbnail} alt="" width={54} height={54} unoptimized={!shouldOptimizeProductImage(product.thumbnail)} /><div><b>{product.title}</b><small>{product.category}{product.sku ? ` · ${product.sku}` : ""}</small></div></div></td>
        <td><b>${product.price.toFixed(2)}</b>{product.discountPercentage > 0 && <small className="adminDiscount">−{product.discountPercentage}% off</small>}</td>
        <td><span className={`adminStatusBadge ${product.isActive ? "active" : "archived"}`}>{product.isActive ? "Active" : "Archived"}</span></td>
        <td><div className="adminProductActions"><button type="button" onClick={() => startEditing(product)} disabled={busy}>Edit</button>{product.isActive ? <button className="archive" type="button" onClick={(event) => requestArchive(product, event.currentTarget)} disabled={busy}>Archive</button> : <button type="button" onClick={() => void restoreProduct(product)} disabled={busy}>Restore</button>}<button className="delete" type="button" onClick={() => void deleteProduct(product)} disabled={busy}>Delete</button></div></td>
      </tr>
    ));
  }

  return (
    <main className="adminProductsPage">
      <div className="adminProductsContainer">
        <section className="adminProductsIntro">
          <div>
            <p className="adminProductsEyebrow">CATALOG</p>
            <h1>Products</h1>
            <p>Add or edit listings, and control which products appear in the shop.</p>
          </div>
          <div className="adminProductSummary">
            <strong>{products.filter((product) => product.isActive).length}</strong>
            <span>active listings</span>
          </div>
        </section>

        {message && <p className={`adminProductsMessage ${messageIsError ? "isError" : "isSuccess"}`} role={messageIsError ? "alert" : "status"}>{message}</p>}

        {products.length === 0 && (
          <section className="sampleImportCard">
            <div><p className="adminProductsEyebrow">GET STARTED</p><h2>Load sample products</h2><p>Import demo listings into your catalog. You can edit or archive them later.</p></div>
            <button type="button" onClick={importSampleCatalog} disabled={busy}>{busy ? "Importing…" : "Import sample products"}</button>
          </section>
        )}

        <section className="adminProductEditor" id="product-editor">
          <div className="adminProductSectionHeading">
            <div><p className="adminProductsEyebrow">PRODUCT DETAILS</p><h2>{editingId ? `Edit product #${editingId}` : "Add a product"}</h2></div>
            {editingId && <button className="adminSubtleButton" type="button" onClick={resetForm}>Cancel editing</button>}
          </div>
          <form className="adminProductForm" onSubmit={saveProduct}>
            <label>Product name<input required minLength={2} maxLength={120} value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} /></label>
            <label>Category<input required minLength={2} maxLength={80} placeholder="e.g. beauty" value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} /></label>
            <label>Brand<input maxLength={100} value={form.brand} onChange={(event) => setForm((current) => ({ ...current, brand: event.target.value }))} /></label>
            <label>SKU <span>Optional, must be unique</span><input maxLength={64} value={form.sku} onChange={(event) => setForm((current) => ({ ...current, sku: event.target.value }))} /></label>
            <label>Price (USD)<input type="number" min="0.01" max="1000000" step="0.01" required value={form.price} onChange={(event) => setForm((current) => ({ ...current, price: event.target.value }))} /></label>
            <label>Discount (%)<input type="number" min="0" max="100" step="0.1" required value={form.discountPercentage} onChange={(event) => setForm((current) => ({ ...current, discountPercentage: event.target.value }))} /></label>
            <label>Minimum order quantity<input type="number" min="1" max={MAX_ORDER_QUANTITY} step="1" required value={form.minimumOrderQuantity} onChange={(event) => setForm((current) => ({ ...current, minimumOrderQuantity: event.target.value }))} /></label>
            <label className="adminProductWideField">Description<textarea required minLength={5} maxLength={2000} rows={3} value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} /></label>
            <label className="adminProductWideField" htmlFor="product-main-image">Main product image<input id="product-main-image" type="file" accept="image/jpeg,image/png,image/webp,image/gif" aria-describedby="product-image-help" required={!form.thumbnail} disabled={busy || uploadingImage} onChange={(event) => void uploadMainImage(event)} /><small id="product-image-help">Choose a JPEG, PNG, WebP, or GIF image, up to 5 MB. The upload is saved with the store.</small></label>
            {form.thumbnail && <div className="adminProductImagePreview"><span>Current main image</span><Image src={form.thumbnail} alt={form.title ? `Preview of ${form.title}` : "Product image preview"} width={88} height={88} unoptimized={!shouldOptimizeProductImage(form.thumbnail)} /></div>}
            <label className="adminProductWideField">Additional image URLs <span>Optional, one HTTPS URL per line</span><textarea rows={2} placeholder="https://…" value={form.imagesText} onChange={(event) => setForm((current) => ({ ...current, imagesText: event.target.value }))} /></label>
            <label>Shipping information<input maxLength={300} placeholder="e.g. Ships in 2–3 business days" value={form.shippingInformation} onChange={(event) => setForm((current) => ({ ...current, shippingInformation: event.target.value }))} /></label>
            <label>Return policy<input maxLength={300} value={form.returnPolicy} onChange={(event) => setForm((current) => ({ ...current, returnPolicy: event.target.value }))} /></label>
            <label className="adminProductWideField">Warranty information<input maxLength={300} value={form.warrantyInformation} onChange={(event) => setForm((current) => ({ ...current, warrantyInformation: event.target.value }))} /></label>
            <label className="adminActiveToggle"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))} /><span>Show this product in the customer shop</span></label>
            <p className="adminProductInventoryNote">New products start with zero stock. Set the quantity on the Inventory page.</p>
            <div className="adminProductFormActions"><button type="submit" disabled={busy || uploadingImage}>{uploadingImage ? "Uploading image…" : busy ? "Saving…" : editingId ? "Save changes" : "Add product"}</button></div>
          </form>
        </section>

        <section className="adminProductCatalog">
          <div className="adminProductSectionHeading">
            <div><p className="adminProductsEyebrow">CATALOG</p><h2>Active products <span>{products.filter((product) => product.isActive).length}</span></h2></div>
            <label className="adminProductSearch">Search products<input type="search" placeholder="Name, category, or SKU" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          </div>
          {activeProducts.length === 0 ? <p className="adminProductEmpty">{search.trim() ? "No active products match your search." : "There are no active products yet. Add a product above."}</p> : (
            <div className="adminProductTableWrap">
              <table className="adminProductTable">
                <thead><tr><th>Product</th><th>Price</th><th>Store status</th><th>Actions</th></tr></thead>
                <tbody>{renderProductRows(activeProducts)}</tbody>
              </table>
            </div>
          )}
        </section>

        <section className="adminProductCatalog adminArchivedCatalog" id="archived-products">
          <div className="adminProductSectionHeading">
            <div><p className="adminProductsEyebrow">HIDDEN FROM THE SHOP</p><h2 ref={archivedHeadingRef} tabIndex={-1}>Archived products <span>{products.filter((product) => !product.isActive).length}</span></h2><p className="adminArchivedDescription">Archived listings stay saved here. Restore one to make it available in the shop again.</p></div>
          </div>
          {archivedProducts.length === 0 ? <p className="adminProductEmpty">{search.trim() ? "No archived products match your search." : "No products have been archived."}</p> : (
            <div className="adminProductTableWrap">
              <table className="adminProductTable">
                <thead><tr><th>Product</th><th>Price</th><th>Store status</th><th>Actions</th></tr></thead>
                <tbody>{renderProductRows(archivedProducts)}</tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {archiveTarget && <div className="adminArchiveDialogBackdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeArchiveDialog(); }}>
        <section ref={archiveDialogRef} className="adminArchiveDialog" role="alertdialog" aria-modal="true" aria-busy={busy} aria-labelledby="adminArchiveDialogTitle" aria-describedby="adminArchiveDialogDescription" tabIndex={-1}>
          <div className="adminArchiveDialogIcon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h16l-1 12H5L4 8Z" /><path d="M3 4h18v4H3zM12 10v6m-3-3 3 3 3-3" /></svg></div>
          <p className="adminProductsEyebrow">PRODUCT VISIBILITY</p>
          <h2 id="adminArchiveDialogTitle">Archive this product?</h2>
          <p className="adminArchiveDialogDescription" id="adminArchiveDialogDescription">This hides the listing from the customer shop. You can restore it later from Archived products. Past order records stay unchanged.</p>
          <div className="adminArchiveProductPreview">
            <Image src={archiveTarget.thumbnail} alt="" width={54} height={54} unoptimized={!shouldOptimizeProductImage(archiveTarget.thumbnail)} />
            <span><strong>{archiveTarget.title}</strong><small>{archiveTarget.category}</small></span>
          </div>
          {archiveError && <p className="adminArchiveDialogError" role="alert">{archiveError}</p>}
          <div className="adminArchiveDialogActions">
            <button ref={archiveCancelButtonRef} type="button" onClick={closeArchiveDialog} disabled={busy}>Keep product</button>
            <button className="confirmArchive" type="button" onClick={() => void archiveProduct(archiveTarget)} disabled={busy}>{busy ? "Archiving…" : "Archive product"}</button>
          </div>
        </section>
      </div>}
    </main>
  );
}
