"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import DataTable, { columnsFor, useLocalTable } from "@/frontend/components/DataTable";
import ProductForm from "@/frontend/components/ProductForm";
import type { Notice } from "@/frontend/components/ProductForm";
import ProductIdentity, { getProductSearchText } from "@/frontend/components/ProductIdentity";
import { apiRequest } from "@/frontend/data/api-client";
import { shouldOptimizeProductImage } from "@/frontend/utils/image-optimization";
import { adminProductsQuery } from "@/frontend/data/queries";
import type { Product } from "@/shared/types/product";

const column = columnsFor<Product>();
const columns = [
  column.accessor(getProductSearchText, { id: "product", header: "Product", sortFn: "text", cell: ({ row }) => <ProductIdentity product={row.original} /> }),
  column.accessor("price", { header: "Price", enableGlobalFilter: false, cell: ({ row: { original: product } }) => <><b>${product.price.toFixed(2)}</b>{product.discountPercentage > 0 && <small className="adminDiscount">−{product.discountPercentage}% off</small>}</> }),
  column.accessor("isActive", { header: "Store status", enableSorting: false, enableGlobalFilter: false, cell: ({ getValue }) => <span className={`adminStatusBadge ${getValue() ? "active" : "archived"}`}>{getValue() ? "Active" : "Archived"}</span> }),
];
const noProducts: Product[] = [];

export default function AdminProducts() {
  const queryClient = useQueryClient();
  const { data: products = noProducts, error } = useQuery(adminProductsQuery);
  const [editing, setEditing] = useState<Product | null>(null);
  // A new number gives the form a fresh start after each save or cancel.
  const [formNumber, setFormNumber] = useState(0);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<Product | null>(null);

  const archiveDialogRef = useRef<HTMLElement>(null);
  const archiveCancelButtonRef = useRef<HTMLButtonElement>(null);
  const archiveTriggerRef = useRef<HTMLElement | null>(null);
  const archivedHeadingRef = useRef<HTMLHeadingElement>(null);

  const activeProducts = useMemo(() => products.filter((product) => product.isActive), [products]);
  const archivedProducts = useMemo(() => products.filter((product) => !product.isActive), [products]);
  const activeTable = useLocalTable({ data: activeProducts, columns, search: search.trim() });
  const archivedTable = useLocalTable({ data: archivedProducts, columns, search: search.trim() });

  const reload = () => queryClient.invalidateQueries(adminProductsQuery);
  const showError = (problem: Error) => setNotice({ text: problem.message, isError: true });
  const setActive = (product: Product, isActive: boolean) => apiRequest(`/api/admin/products/${product.id}`, { method: "PATCH", body: { isActive } });

  const archive = useMutation({
    mutationFn: (product: Product) => setActive(product, false),
    onMutate: () => setNotice(null),
    onSuccess: async () => {
      await reload();
      setArchiveTarget(null);
      window.requestAnimationFrame(() => archivedHeadingRef.current?.focus());
      setNotice({ text: "Product archived.", isError: false });
    },
  });
  const restore = useMutation({
    mutationFn: (product: Product) => setActive(product, true),
    onMutate: () => setNotice(null),
    onError: showError,
    onSuccess: async () => {
      await reload();
      setNotice({ text: "Product restored to the shop.", isError: false });
    },
  });
  const remove = useMutation({
    mutationFn: (product: Product) => apiRequest(`/api/admin/products/${product.id}`, { method: "DELETE" }),
    onMutate: () => setNotice(null),
    onError: showError,
    onSuccess: async (_result, product) => {
      await reload();
      if (editing?.id === product.id) resetForm();
      setNotice({ text: "Product deleted.", isError: false });
    },
  });
  const importSamples = useMutation({
    mutationFn: () => apiRequest<{ imported: number }>("/api/admin/products/import-samples", { method: "POST" }),
    onMutate: () => setNotice(null),
    onError: showError,
    onSuccess: async ({ imported }) => {
      await reload();
      setNotice({ text: `${imported} sample products imported.`, isError: false });
    },
  });
  const busy = archive.isPending || restore.isPending || remove.isPending;

  useEffect(() => {
    if (!archiveTarget) return;
    if (archive.isPending) archiveDialogRef.current?.focus();
    else archiveCancelButtonRef.current?.focus();

    function handleDialogKeys(event: KeyboardEvent) {
      if (event.key === "Escape" && !archive.isPending) {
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
  }, [archiveTarget, archive.isPending]);

  function resetForm() {
    setEditing(null);
    setFormNumber((number) => number + 1);
  }

  function startEditing(product: Product) {
    setEditing(product);
    setNotice(null);
    document.getElementById("product-editor")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function requestArchive(product: Product, trigger: HTMLElement) {
    archiveTriggerRef.current = trigger;
    archive.reset();
    setArchiveTarget(product);
  }

  function closeArchiveDialog() {
    if (archive.isPending) return;
    setArchiveTarget(null);
    window.requestAnimationFrame(() => archiveTriggerRef.current?.focus());
  }

  function deleteProduct(product: Product) {
    if (window.confirm(`Permanently delete “${product.title}”? Products in order history cannot be deleted. This action cannot be undone.`)) remove.mutate(product);
  }

  const renderActions = (product: Product) => (
    <div className="adminProductActions">
      <button type="button" onClick={() => startEditing(product)} disabled={busy}>Edit</button>
      {product.isActive
        ? <button className="archive" type="button" onClick={(event) => requestArchive(product, event.currentTarget)} disabled={busy}>Archive</button>
        : <button type="button" onClick={() => restore.mutate(product)} disabled={busy}>Restore</button>}
      <button className="delete" type="button" onClick={() => deleteProduct(product)} disabled={busy}>Delete</button>
    </div>
  );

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
            <strong>{activeProducts.length}</strong>
            <span>active listings</span>
          </div>
        </section>

        {notice && <p className={`adminProductsMessage ${notice.isError ? "isError" : "isSuccess"}`} role={notice.isError ? "alert" : "status"}>{notice.text}</p>}
        {error && !notice && <p className="adminProductsMessage isError" role="alert">{error.message}</p>}

        {products.length === 0 && !error && (
          <section className="sampleImportCard">
            <div><p className="adminProductsEyebrow">GET STARTED</p><h2>Load sample products</h2><p>Import demo listings into your catalog. You can edit or archive them later.</p></div>
            <button type="button" onClick={() => importSamples.mutate()} disabled={importSamples.isPending}>{importSamples.isPending ? "Importing…" : "Import sample products"}</button>
          </section>
        )}

        <section className="adminProductEditor" id="product-editor">
          <div className="adminProductSectionHeading">
            <div><p className="adminProductsEyebrow">PRODUCT DETAILS</p><h2>{editing ? `Edit product #${editing.id}` : "Add a product"}</h2></div>
            {editing && <button className="adminSubtleButton" type="button" onClick={resetForm}>Cancel editing</button>}
          </div>
          <ProductForm key={`${editing?.id ?? "new"}-${formNumber}`} product={editing} onNotice={setNotice} onSaved={resetForm} />
        </section>

        <section className="adminProductCatalog">
          <div className="adminProductSectionHeading">
            <div><p className="adminProductsEyebrow">CATALOG</p><h2>Active products <span>{activeProducts.length}</span></h2></div>
            <label className="adminProductSearch">Search products<input type="search" placeholder="Name, category, or SKU" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          </div>
          {activeTable.getRowCount() === 0
            ? <p className="adminProductEmpty">{search.trim() ? "No active products match your search." : "There are no active products yet. Add a product above."}</p>
            : <DataTable table={activeTable} actionsLabel="Actions" renderActions={renderActions} />}
        </section>

        <section className="adminProductCatalog adminArchivedCatalog" id="archived-products">
          <div className="adminProductSectionHeading">
            <div><p className="adminProductsEyebrow">HIDDEN FROM THE SHOP</p><h2 ref={archivedHeadingRef} tabIndex={-1}>Archived products <span>{archivedProducts.length}</span></h2><p className="adminArchivedDescription">Archived listings stay saved here. Restore one to make it available in the shop again.</p></div>
          </div>
          {archivedTable.getRowCount() === 0
            ? <p className="adminProductEmpty">{search.trim() ? "No archived products match your search." : "No products have been archived."}</p>
            : <DataTable table={archivedTable} actionsLabel="Actions" renderActions={renderActions} />}
        </section>
      </div>

      {archiveTarget && <div className="adminArchiveDialogBackdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeArchiveDialog(); }}>
        <section ref={archiveDialogRef} className="adminArchiveDialog" role="alertdialog" aria-modal="true" aria-busy={archive.isPending} aria-labelledby="adminArchiveDialogTitle" aria-describedby="adminArchiveDialogDescription" tabIndex={-1}>
          <div className="adminArchiveDialogIcon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h16l-1 12H5L4 8Z" /><path d="M3 4h18v4H3zM12 10v6m-3-3 3 3 3-3" /></svg></div>
          <p className="adminProductsEyebrow">PRODUCT VISIBILITY</p>
          <h2 id="adminArchiveDialogTitle">Archive this product?</h2>
          <p className="adminArchiveDialogDescription" id="adminArchiveDialogDescription">This hides the listing from the customer shop. You can restore it later from Archived products. Past order records stay unchanged.</p>
          <div className="adminArchiveProductPreview">
            <Image src={archiveTarget.thumbnail} alt="" width={54} height={54} unoptimized={!shouldOptimizeProductImage(archiveTarget.thumbnail)} />
            <span><strong>{archiveTarget.title}</strong><small>{archiveTarget.category}</small></span>
          </div>
          {archive.isError && <p className="adminArchiveDialogError" role="alert">{archive.error.message}</p>}
          <div className="adminArchiveDialogActions">
            <button ref={archiveCancelButtonRef} type="button" onClick={closeArchiveDialog} disabled={archive.isPending}>Keep product</button>
            <button className="confirmArchive" type="button" onClick={() => archive.mutate(archiveTarget)} disabled={archive.isPending}>{archive.isPending ? "Archiving…" : "Archive product"}</button>
          </div>
        </section>
      </div>}
    </main>
  );
}
