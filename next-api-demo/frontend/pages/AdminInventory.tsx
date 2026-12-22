"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import DataTable, { columnsFor, useLocalTable } from "@/frontend/components/DataTable";
import type { Notice } from "@/frontend/components/ProductForm";
import ProductIdentity, { getProductSearchText } from "@/frontend/components/ProductIdentity";
import { apiRequest } from "@/frontend/data/api-client";
import { adminProductsQuery } from "@/frontend/data/queries";
import type { Product } from "@/shared/types/product";

type StockFilter = "all" | "low" | "out";

const column = columnsFor<Product>();
const columns = [
  column.accessor(getProductSearchText, { id: "product", header: "Product", sortFn: "text", cell: ({ row }) => <ProductIdentity product={row.original} /> }),
  column.accessor("isActive", { header: "Shop status", enableSorting: false, enableGlobalFilter: false, cell: ({ getValue }) => <span className={`adminStatusBadge ${getValue() ? "active" : "archived"}`}>{getValue() ? "Active" : "Archived"}</span> }),
  // The first click on this heading shows the lowest stock, which needs attention first.
  column.accessor("stock", { header: "Available", sortDescFirst: false, enableGlobalFilter: false, cell: ({ getValue }) => <span className={`adminStockBadge ${getValue() === 0 ? "out" : getValue() <= 5 ? "low" : ""}`}>{getValue()} units</span> }),
];
const noProducts: Product[] = [];

function StockEditor({ product, onNotice }: { product: Product; onNotice: (notice: Notice | null) => void }) {
  const queryClient = useQueryClient();
  // null means the box still shows the saved quantity.
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? String(product.stock);

  const save = useMutation({
    mutationFn: (stock: number) => apiRequest<{ product: { stock: number } }>("/api/admin/inventory", { method: "PATCH", body: { productId: product.id, stock } }),
    onMutate: () => onNotice(null),
    onError: (error) => onNotice({ text: error.message, isError: true }),
    onSuccess: (result) => {
      queryClient.setQueryData(adminProductsQuery.queryKey, (products) => products?.map((item) => item.id === product.id ? { ...item, stock: result.product.stock } : item));
      setDraft(null);
      onNotice({ text: `Stock updated for ${product.title}.`, isError: false });
    },
  });

  function saveStock() {
    const stock = Number(value);
    if (!/^\d+$/.test(value.trim()) || stock > 1_000_000) onNotice({ text: "Stock must be a whole number from 0 to 1,000,000.", isError: true });
    else save.mutate(stock);
  }

  return (
    <div className="adminStockEditor">
      <input className="adminInventoryQuantity" type="number" min="0" max="1000000" step="1" inputMode="numeric" aria-label={`Set available stock for ${product.title}`} value={value} onChange={(event) => setDraft(event.target.value)} />
      <button className="adminInventorySaveButton" type="button" onClick={saveStock} disabled={value === String(product.stock) || save.isPending}>{save.isPending ? "Saving…" : "Save"}</button>
    </div>
  );
}

export default function AdminInventory({ initialFilter = "all" }: { initialFilter?: StockFilter }) {
  const { data: products = noProducts, error } = useQuery(adminProductsQuery);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StockFilter>(initialFilter);
  const [notice, setNotice] = useState<Notice | null>(null);

  const activeProducts = products.filter((product) => product.isActive);
  const lowStockCount = activeProducts.filter((product) => product.stock > 0 && product.stock <= 5).length;
  const outOfStockCount = activeProducts.filter((product) => product.stock === 0).length;

  const matchingProducts = useMemo(() => products.filter((product) => filter === "all"
    || (product.isActive && (filter === "out" ? product.stock === 0 : product.stock > 0 && product.stock <= 5))), [filter, products]);
  const table = useLocalTable({ data: matchingProducts, columns, search: search.trim() });

  return (
    <main className="adminProductsPage">
      <div className="adminProductsContainer">
        <section className="adminProductsIntro">
          <div>
            <p className="adminProductsEyebrow">STORE OPERATIONS</p>
            <h1>Inventory</h1>
            <p>Set available quantities here. Product details are managed on the Products page.</p>
          </div>
          <Link className="adminInventoryAddLink" href="/dashboard/admin/products#product-editor">Add a product</Link>
        </section>

        <section className="adminInventorySummary" aria-label="Inventory summary">
          <article><span>Active products</span><strong>{activeProducts.length}</strong></article>
          <article className={lowStockCount ? "warning" : ""}><span>Low stock</span><strong>{lowStockCount}</strong></article>
          <article className={outOfStockCount ? "danger" : ""}><span>Out of stock</span><strong>{outOfStockCount}</strong></article>
        </section>

        {notice && <p className={`adminProductsMessage ${notice.isError ? "isError" : "isSuccess"}`} role={notice.isError ? "alert" : "status"}>{notice.text}</p>}
        {error && !notice && <p className="adminProductsMessage isError" role="alert">{error.message}</p>}

        <section className="adminProductCatalog">
          <div className="adminInventoryControls">
            <label className="adminProductSearch">Search products
              <input type="search" placeholder="Name, category, or SKU" value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
            <label className="adminProductSearch">Stock level
              <select value={filter} onChange={(event) => setFilter(event.target.value as StockFilter)}>
                <option value="all">All products</option>
                <option value="low">Low stock (1-5)</option>
                <option value="out">Out of stock</option>
              </select>
            </label>
          </div>

          {table.getRowCount() === 0 ? (
            <div className="adminProductEmpty">
              <p>{products.length === 0 ? "No products yet. Add a listing before setting its stock." : "No products match these filters."}</p>
              {products.length === 0 && <Link href="/dashboard/admin/products#product-editor">Add a product</Link>}
            </div>
          ) : <DataTable table={table} className="adminInventoryTable" actionsLabel="Set quantity" renderActions={(product) => <StockEditor product={product} onNotice={setNotice} />} />}
        </section>
      </div>
    </main>
  );
}
