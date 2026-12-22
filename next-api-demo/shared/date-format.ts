type DateValue = string | number | Date;

const monthNames = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function asDate(value: DateValue): Date {
  return value instanceof Date ? value : new Date(value);
}

export function formatDate(value: DateValue): string {
  const date = asDate(value);
  if (Number.isNaN(date.getTime())) return "Unknown date";

  return `${monthNames[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

export function formatDateTime(value: DateValue): string {
  const date = asDate(value);
  if (Number.isNaN(date.getTime())) return "Unknown date";

  const hour24 = date.getUTCHours();
  const hour12 = hour24 % 12 || 12;
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  const period = hour24 >= 12 ? "PM" : "AM";

  return `${formatDate(date)} at ${hour12}:${minutes} ${period} UTC`;
}
