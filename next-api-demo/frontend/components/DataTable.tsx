"use client";

import {
  columnFilteringFeature, createColumnHelper, createFilteredRowModel, createPaginatedRowModel, createSortedRowModel,
  filterFn_includesString, globalFilteringFeature, rowPaginationFeature, rowSortingFeature, sortFn_text, tableFeatures, useTable,
} from "@tanstack/react-table";
import type { ColumnDef, PaginationState, ReactTable, RowData, SortingState } from "@tanstack/react-table";
import { useState } from "react";
import type { ReactNode } from "react";

// TanStack Table does the searching, sorting, and paging. This file adds the HTML around it.
export const tableParts = tableFeatures({
  columnFilteringFeature, globalFilteringFeature, rowSortingFeature, rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns: { includesString: filterFn_includesString },
  sortFns: { text: sortFn_text },
});
export type TableParts = typeof tableParts;
export const columnsFor = <T extends RowData>() => createColumnHelper<TableParts, T>();

type LocalTableOptions<T extends RowData> = {
  data: T[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each column has its own value type
  columns: ColumnDef<TableParts, T, any>[];
  search?: string;
  pageSize?: number;
};

// For lists that are already fully in the browser.
export function useLocalTable<T extends RowData & { id: number }>({ data, columns, search = "", pageSize = 20 }: LocalTableOptions<T>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize });
  const [lastSearch, setLastSearch] = useState(search);
  const table = useTable({
    features: tableParts,
    data, columns,
    getRowId: (row) => String(row.id),
    state: { sorting, pagination, globalFilter: search },
    onSortingChange: (update) => { setSorting(update); setPagination((current) => ({ ...current, pageIndex: 0 })); },
    onPaginationChange: setPagination,
    globalFilterFn: "includesString",
    enableMultiSort: false,
    // Saving a row must not jump back to the first page.
    autoResetPageIndex: false,
  });

  if (search !== lastSearch) {
    setLastSearch(search);
    setPagination({ pageIndex: 0, pageSize });
  }
  // Step back when the last row of the last page disappears.
  const lastPage = Math.max(0, table.getPageCount() - 1);
  if (pagination.pageIndex > lastPage) setPagination({ pageIndex: lastPage, pageSize });
  return table;
}

type DataTableProps<T extends RowData> = {
  table: ReactTable<TableParts, T>;
  className?: string;
  actionsLabel: ReactNode;
  // Buttons and links for one row.
  renderActions: (row: T) => ReactNode;
  busy?: boolean;
};

export default function DataTable<T extends RowData>({ table, className = "", actionsLabel, renderActions, busy }: DataTableProps<T>) {
  const { pageIndex } = table.state.pagination;
  const pageCount = table.getPageCount();
  return (
    <>
      <div className="adminProductTableWrap" aria-busy={busy}>
        <table className={`adminProductTable ${className}`}>
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const direction = header.column.getIsSorted();
                  return (
                    <th key={header.id} aria-sort={direction === "asc" ? "ascending" : direction === "desc" ? "descending" : undefined}>
                      {header.column.getCanSort() ? (
                        <button className="tableSortButton" type="button" onClick={header.column.getToggleSortingHandler()}>
                          <table.FlexRender header={header} /> <span aria-hidden="true">{direction === "asc" ? "▲" : direction === "desc" ? "▼" : "↕"}</span>
                        </button>
                      ) : <table.FlexRender header={header} />}
                    </th>
                  );
                })}
                <th>{actionsLabel}</th>
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id}>
                {row.getAllCells().map((cell) => <td key={cell.id}><table.FlexRender cell={cell} /></td>)}
                <td>{renderActions(row.original)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pageCount > 1 && (
        <nav className="pagination" aria-label="Table pages">
          <button type="button" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>← Previous</button>
          <b role="status">Page {pageIndex + 1} of {pageCount}</b>
          <button type="button" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>Next →</button>
        </nav>
      )}
    </>
  );
}
