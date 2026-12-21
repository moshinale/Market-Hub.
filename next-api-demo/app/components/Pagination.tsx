import Link from "next/link";

type PaginationProps = { page: number; pageCount: number; hrefFor: (page: number) => string };

export default function Pagination({ page, pageCount, hrefFor }: PaginationProps) {
  if (pageCount < 2) return null;
  return (
    <nav className="pagination" aria-label="Pages">
      {page > 1 ? <Link href={hrefFor(page - 1)} rel="prev">← Previous</Link> : <span aria-disabled="true">← Previous</span>}
      <b aria-current="page">Page {page} of {pageCount}</b>
      {page < pageCount ? <Link href={hrefFor(page + 1)} rel="next">Next →</Link> : <span aria-disabled="true">Next →</span>}
    </nav>
  );
}
