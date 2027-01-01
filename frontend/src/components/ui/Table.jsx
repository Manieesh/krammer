import { forwardRef, useMemo } from "react";

export const Table = forwardRef(function Table({
  columns,
  data,
  keyField = "id",
  sortable = false,
  onSort,
  sortBy,
  sortOrder,
  selectable = false,
  selectedRows = [],
  onSelectionChange,
  rowActions,
  emptyMessage = "No data available",
  loading = false,
  className = "",
  ...props
}, ref) {
  const handleSort = (column) => {
    if (!sortable || !column.sortable || !onSort) return;
    if (sortBy === column.field) {
      onSort(column.field, sortOrder === "asc" ? "desc" : "asc");
    } else {
      onSort(column.field, "asc");
    }
  };

  const isSelected = (row) => selectedRows.includes(row[keyField]);
  const allSelected = data.length > 0 && data.every((row) => isSelected(row));
  const someSelected = data.length > 0 && data.some((row) => isSelected(row));

  const handleSelectAll = () => {
    if (!onSelectionChange) return;
    if (allSelected) {
      onSelectionChange([]);
    } else {
      onSelectionChange(data.map((row) => row[keyField]));
    }
  };

  const handleSelectRow = (row) => {
    if (!onSelectionChange) return;
    if (isSelected(row)) {
      onSelectionChange(selectedRows.filter((id) => id !== row[keyField]));
    } else {
      onSelectionChange([...selectedRows, row[keyField]]);
    }
  };

  return (
    <div className={`table-wrapper ${className}`.trim()} ref={ref} {...props}>
      {loading && (
        <div className="table-loading" role="status" aria-label="Loading table data">
          <div className="loading-spinner" />
          <span>Loading...</span>
        </div>
      )}
      <table className="table" role="grid">
        <thead>
          <tr>
            {selectable && (
              <th scope="col" style={{ width: "48px" }}>
                <input
                  type="checkbox"
                  checked={allSelected}
                  indeterminate={someSelected && !allSelected}
                  onChange={handleSelectAll}
                  aria-label={allSelected ? "Deselect all" : "Select all"}
                />
              </th>
            )}
            {columns.map((column) => (
              <th key={column.field} scope="col" style={column.width ? { width: column.width } : undefined}>
                <button
                  type="button"
                  className={`table-sort-button ${column.sortable && sortable ? "sortable" : ""} ${sortBy === column.field ? `sorted-${sortOrder}` : ""}`}
                  onClick={() => handleSort(column)}
                  disabled={!column.sortable || !sortable}
                  aria-sort={sortBy === column.field ? (sortOrder === "asc" ? "ascending" : "descending") : "none"}
                >
                  <span>{column.header}</span>
                  {column.sortable && sortable && (
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M7 16l5-5 5 5M7 8l5 5 5-5" />
                    </svg>
                  )}
                </button>
              </th>
            ))}
            {rowActions && <th scope="col" style={{ width: "120px", textAlign: "right" }}>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {data.length === 0 && !loading && (
            <tr>
              <td colSpan={columns.length + (selectable ? 1 : 0) + (rowActions ? 1 : 0)} className="table-empty">
                {emptyMessage}
              </td>
            </tr>
          )}
          {data.map((row) => (
            <tr key={row[keyField]} className={isSelected(row) ? "selected" : ""}>
              {selectable && (
                <td>
                  <input
                    type="checkbox"
                    checked={isSelected(row)}
                    onChange={() => handleSelectRow(row)}
                    onClick={(e) => e.stopPropagation()}
                    aria-label={`Select ${row.name || row[keyField]}`}
                  />
                </td>
              )}
              {columns.map((column) => (
                <td key={column.field}>
                  {column.render ? column.render(row[column.field], row) : row[column.field]}
                </td>
              ))}
              {rowActions && (
                <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                  <div className="table-actions">
                    {rowActions.map((action) => (
                      <button
                        key={action.key}
                        type="button"
                        className={`table-action ${action.variant || ""}`}
                        onClick={(e) => { e.stopPropagation(); action.onClick(row); }}
                        disabled={action.disabled?.(row)}
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
});

Table.displayName = "Table";

export function Pagination({
  currentPage = 1,
  totalPages,
  onPageChange,
  pageSize,
  totalItems,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50, 100],
  className = "",
}) {
  const pages = useMemo(() => {
    if (totalPages <= 1) return [];
    const result = [];
    const showPages = 5;
    let start = Math.max(1, currentPage - Math.floor(showPages / 2));
    let end = Math.min(totalPages, start + showPages - 1);

    if (end - start + 1 < showPages) {
      start = Math.max(1, end - showPages + 1);
    }

    for (let i = start; i <= end; i++) {
      result.push(i);
    }
    return result;
  }, [currentPage, totalPages]);

  if (totalPages <= 1) return null;

  return (
    <nav className={`pagination ${className}`.trim()} aria-label="Pagination">
      {pageSizeOptions.length > 1 && (
        <div className="pagination-size">
          <label className="pagination-size-label">
            Rows per page:
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange?.(Number(e.target.value))}
              className="input select"
              style={{ width: "auto", minWidth: "80px" }}
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className="pagination-controls">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => onPageChange(1)}
          disabled={currentPage === 1}
          aria-label="First page"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <polyline points="17 18 11 12 17 6" />
            <polyline points="7 18 11 12 7 6" />
          </svg>
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage === 1}
          aria-label="Previous page"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
        <div className="pagination-pages" role="group" aria-label="Pages">
          {pages[0] > 1 && (
            <>
              <button
                type="button"
                className="pagination-page"
                onClick={() => onPageChange(1)}
                aria-label="Page 1"
              >
                1
              </button>
              {pages[0] > 2 && <span className="pagination-ellipsis" aria-hidden="true">…</span>}
            </>
          )}
          {pages.map((page) => (
            <button
              key={page}
              type="button"
              className={`pagination-page ${page === currentPage ? "active" : ""}`}
              onClick={() => onPageChange(page)}
              aria-label={`Page ${page}`}
              aria-current={page === currentPage ? "page" : undefined}
            >
              {page}
            </button>
          ))}
          {pages[pages.length - 1] < totalPages && (
            <>
              {pages[pages.length - 1] < totalPages - 1 && <span className="pagination-ellipsis" aria-hidden="true">…</span>}
              <button
                type="button"
                className="pagination-page"
                onClick={() => onPageChange(totalPages)}
                aria-label={`Page ${totalPages}`}
              >
                {totalPages}
              </button>
            </>
          )}
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage === totalPages}
          aria-label="Next page"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => onPageChange(totalPages)}
          disabled={currentPage === totalPages}
          aria-label="Last page"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <polyline points="7 18 13 12 7 6" />
            <polyline points="17 18 13 12 17 6" />
          </svg>
        </button>
      </div>
      {totalItems && (
        <div className="pagination-info" aria-live="polite">
          Showing {((currentPage - 1) * (pageSize || 10)) + 1} to {Math.min(currentPage * (pageSize || 10), totalItems)} of {totalItems} items
        </div>
      )}
    </nav>
  );
}