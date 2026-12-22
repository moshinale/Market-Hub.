// The date ranges on the analytics page. The screen shows them and the server counts with them.
export const analyticsRanges = [
  { key: "7d", label: "Last 7 days", days: 7 },
  { key: "30d", label: "Last 30 days", days: 30 },
  { key: "90d", label: "Last 90 days", days: 90 },
  { key: "12m", label: "Last 12 months", days: 365 },
] as const;
export type AnalyticsRange = (typeof analyticsRanges)[number]["key"];

export function parseAnalyticsRange(value: unknown): AnalyticsRange {
  return analyticsRanges.find((range) => range.key === value)?.key ?? "30d";
}
