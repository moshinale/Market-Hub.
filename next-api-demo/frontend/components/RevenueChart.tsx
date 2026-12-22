"use client";

import { useState } from "react";
import type { KeyboardEvent } from "react";
import { formatPrice } from "@/shared/money";

type Point = { key: string; label: string; revenue: number; orders: number };

// Pick a round axis maximum so the gridlines land on clean numbers.
function getAxisMaximum(largest: number) {
  if (largest <= 0) return 100;
  const step = 10 ** Math.floor(Math.log10(largest / 4));
  const tick = [1, 2, 5, 10].map((factor) => factor * step).find((value) => value * 4 >= largest) ?? 10 * step;
  return Math.max(4, tick * 4);
}

const formatTick = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: value >= 10_000 ? "compact" : "standard", maximumFractionDigits: 0 }).format(value);

export default function RevenueChart({ points }: { points: Point[] }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const maximum = getAxisMaximum(Math.max(...points.map((point) => point.revenue)));
  const active = activeIndex === null ? null : points[activeIndex];
  const labelEvery = Math.ceil(points.length / 6);
  const tooltipPosition = Math.min(88, Math.max(14, (((activeIndex ?? 0) + 0.5) / points.length) * 100));

  function moveWithKeyboard(event: KeyboardEvent) {
    const move = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
    if (!move) return;
    event.preventDefault();
    setActiveIndex((index) => Math.min(points.length - 1, Math.max(0, (index ?? (move > 0 ? -1 : points.length)) + move)));
  }

  return (
    <>
      <div className="revenueChart" tabIndex={0} role="group" aria-label="Revenue chart. Use the left and right arrow keys to read each bar." onKeyDown={moveWithKeyboard} onBlur={() => setActiveIndex(null)} onPointerLeave={() => setActiveIndex(null)}>
        <div className="revenueChartGrid" aria-hidden="true">
          {[4, 3, 2, 1, 0].map((line) => <div key={line}><span>{formatTick((maximum / 4) * line)}</span></div>)}
        </div>
        <div className="revenueChartBars" aria-hidden="true">
          {points.map((point, index) => (
            <div className={`revenueChartBand${index === activeIndex ? " active" : ""}`} key={point.key} onPointerEnter={() => setActiveIndex(index)} onPointerDown={() => setActiveIndex(index)}>
              <div style={{ height: `${(point.revenue / maximum) * 100}%` }} />
              {index % labelEvery === 0 && <small>{point.label}</small>}
            </div>
          ))}
        </div>
        <div className={`revenueChartTooltip${active ? " visible" : ""}`} role="status" style={{ left: `${tooltipPosition}%` }}>
          {active && <><strong>{formatPrice(active.revenue)}</strong><span>{active.label} · {active.orders} paid {active.orders === 1 ? "order" : "orders"}</span></>}
        </div>
      </div>
      <details className="chartTable">
        <summary>View as a table</summary>
        <div className="adminProductTableWrap">
          <table className="adminProductTable">
            <thead><tr><th>Date</th><th>Paid orders</th><th>Revenue</th></tr></thead>
            <tbody>{points.map((point) => <tr key={point.key}><td>{point.label}</td><td>{point.orders}</td><td>{formatPrice(point.revenue)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </>
  );
}
