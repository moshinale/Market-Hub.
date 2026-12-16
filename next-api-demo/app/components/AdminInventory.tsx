"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { Product } from "@/types/product";
import { shouldOptimizeProductImage } from "@/lib/image-optimization";

type StockFilter = "all" | "low" | "out";

export default function AdminInventory({ initialProducts, initialFilter = "all" }: { initialProducts: Product[]; initialFilter?: StockFilter }) {
  const [products, setProducts] = useState(initialProducts);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StockFilter>(initialFilter);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);

  const activeProducts = products.filter((product) => product.isActive);
  const lowStockCount = activeProducts.filter((product) => product.stock > 0 && product.stock <= 5).length;
  const outOfStockCount = activeProducts.filter((product) => product.stock === 0).length;

  const visibleProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) => {
      const matchesSearch = !query || `${product.title} ${product.category} ${product.sku ?? ""}`.toLowerCase().includes(query);
      const matchesStock = filter === "all"
        || (filter === "low" && product.isActive && product.stock > 0 && product.stock <= 5)
        || (filter === "out" && product.isActive && product.stock === 0);
      return matchesSearch && matchesStock;
    });
  }, [filter, products, search]);

  async function saveStock(product: Product) {
    const rawValue = drafts[product.id] ?? String(product.stock);
    if (!/^\d+$/.test(rawValue.trim())) {
      setMessage("Stock must be a whole number from 0 to 1,000,000.");
      setMessageIsError(true);
      return;
    }

    const stock = Number(rawValue);
    if (!Number.isSafeInteger(stock) || stock < 0 || stock > 1_000_000) {
      setMessage("Stock must be a whole number from 0 to 1,000,000.");
      setMessageIsError(true);
      return;
    }

    setSavingId(product.id);
    setMessage("");
    try {
      const response = await fetch("/api/admin/inventory", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: product.id, stock }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The stock quantity could not be saved.");

      setProducts((current) => current.map((item) => item.id === product.id ? { ...item, stock: data.product.stock } : item));
      setDrafts((current) => {
        const next = { ...current };
        delete next[product.id];
        return next;
      });
      setMessage(`Stock updated for ${product.title}.`);
      setMessageIsError(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The stock quantity could not be saved.");
      setMessageIsError(true);
    } finally {
      setSavingId(null);
    }
  }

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

        {message && <p className={`adminProductsMessage ${messageIsError ? "isError" : "isSuccess"}`} role={messageIsError ? "alert" : "status"}>{message}</p>}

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

          {visibleProducts.length === 0 ? (
            <div className="adminProductEmpty">
              <p>{products.length === 0 ? "No products yet. Add a listing before setting its stock." : "No products match these filters."}</p>
              {products.length === 0 && <Link href="/dashboard/admin/products#product-editor">Add a product</Link>}
            </div>
          ) : (
            <div className="adminProductTableWrap">
              <table className="adminProductTable adminInventoryTable">
                <thead><tr><th>Product</th><th>Shop status</th><th>Available</th><th>Set quantity</th><th>Action</th></tr></thead>
                <tbody>{visibleProducts.map((product) => {
                  const value = drafts[product.id] ?? String(product.stock);
                  const changed = value !== String(product.stock);
                  return (
                    <tr key={product.id}>
                      <td><div className="adminProductIdentity"><Image src={product.thumbnail} alt="" width={54} height={54} unoptimized={!shouldOptimizeProductImage(product.thumbnail)} /><div><b>{product.title}</b><small>{product.category}{product.sku ? ` · ${product.sku}` : ""}</small></div></div></td>
                      <td><span className={`adminStatusBadge ${product.isActive ? "active" : "archived"}`}>{product.isActive ? "Active" : "Archived"}</span></td>
                      <td><span className={`adminStockBadge ${product.stock === 0 ? "out" : product.stock <= 5 ? "low" : ""}`}>{product.stock} units</span></td>
                      <td><input className="adminInventoryQuantity" type="number" min="0" max="1000000" step="1" inputMode="numeric" aria-label={`Set available stock for ${product.title}`} value={value} onChange={(event) => setDrafts((current) => ({ ...current, [product.id]: event.target.value }))} /></td>
                      <td><button className="adminInventorySaveButton" type="button" onClick={() => void saveStock(product)} disabled={!changed || savingId !== null}>{savingId === product.id ? "Saving…" : "Save"}</button></td>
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
