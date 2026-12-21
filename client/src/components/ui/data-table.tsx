"use client";

import { useMemo, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  MoreHorizontal,
} from "lucide-react";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import EmptyState from "@/components/ui/empty-state";
import ErrorState from "@/components/ui/error-state";
import TableSkeleton from "@/components/ui/skeleton-table";
import type { IconComponent } from "@/types/common";
import { cn } from "cn";

export interface DataTableSort {
  key: string;
  direction: "asc" | "desc";
}

export interface DataTableColumn<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  /** Set false for a column that must always stay visible (e.g. the name column). */
  hideable?: boolean;
  className?: string;
}

export interface DataTableRowAction<T> {
  label: string;
  onClick: (row: T) => void;
  destructive?: boolean;
  disabled?: (row: T) => boolean;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  getRowId: (row: T) => string;

  sort?: DataTableSort | null;
  onSortChange?: (sort: DataTableSort | null) => void;

  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];

  selectable?: boolean;
  selectedIds?: Set<string>;
  onSelectedIdsChange?: (ids: Set<string>) => void;
  bulkActions?: { label: string; onClick: (ids: Set<string>) => void; destructive?: boolean }[];

  rowActions?: (row: T) => DataTableRowAction<T>[];

  hiddenKeys?: Set<string>;
  onHiddenKeysChange?: (keys: Set<string>) => void;

  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  emptyIcon?: IconComponent;
  emptyTitle?: string;
  emptyDescription?: string;

  /** Card rendering for the <sm breakpoint; auto-built from columns if omitted. */
  renderCard?: (row: T) => ReactNode;
  stickyHeader?: boolean;
  className?: string;
}

function SortIcon({ direction }: { direction?: "asc" | "desc" }) {
  if (direction === "asc") return <ArrowUp size={13} />;
  if (direction === "desc") return <ArrowDown size={13} />;
  return <ArrowUpDown size={13} className="opacity-40" />;
}

export default function DataTable<T>({
  columns,
  data,
  getRowId,
  sort,
  onSortChange,
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50],
  selectable,
  selectedIds,
  onSelectedIdsChange,
  bulkActions,
  rowActions,
  hiddenKeys,
  onHiddenKeysChange,
  isLoading,
  isError,
  onRetry,
  emptyIcon,
  emptyTitle = "No results",
  emptyDescription,
  renderCard,
  stickyHeader = true,
  className,
}: DataTableProps<T>) {
  const visibleColumns = useMemo(
    () => columns.filter((c) => !hiddenKeys?.has(c.key)),
    [columns, hiddenKeys],
  );
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const selected = selectedIds ?? new Set<string>();
  const allRowIds = data.map(getRowId);
  const allSelected = allRowIds.length > 0 && allRowIds.every((id) => selected.has(id));
  const someSelected = allRowIds.some((id) => selected.has(id)) && !allSelected;

  function toggleSort(key: string) {
    if (!onSortChange) return;
    if (!sort || sort.key !== key) {
      onSortChange({ key, direction: "asc" });
    } else if (sort.direction === "asc") {
      onSortChange({ key, direction: "desc" });
    } else {
      onSortChange(null);
    }
  }

  function toggleRow(id: string) {
    if (!onSelectedIdsChange) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onSelectedIdsChange(next);
  }

  function toggleAll() {
    if (!onSelectedIdsChange) return;
    if (allSelected) {
      const next = new Set(selected);
      for (const id of allRowIds) next.delete(id);
      onSelectedIdsChange(next);
    } else {
      onSelectedIdsChange(new Set([...selected, ...allRowIds]));
    }
  }

  function toggleHidden(key: string) {
    if (!onHiddenKeysChange) return;
    const next = new Set(hiddenKeys ?? []);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onHiddenKeysChange(next);
  }

  const showToolbar = !!onHiddenKeysChange || (selectable && selected.size > 0);

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {showToolbar && (
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs text-muted-foreground">
            {selectable && selected.size > 0
              ? `${selected.size} selected`
              : null}
          </div>
          <div className="flex items-center gap-2">
            {selectable && selected.size > 0 && bulkActions && (
              <div className="flex items-center gap-1.5">
                {bulkActions.map((action) => (
                  <Button
                    key={action.label}
                    size="sm"
                    variant={action.destructive ? "destructive" : "outline"}
                    onClick={() => action.onClick(selected)}
                  >
                    {action.label}
                  </Button>
                ))}
              </div>
            )}
            {onHiddenKeysChange && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="outline">
                    <Columns3 size={14} />
                    Columns
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {columns
                    .filter((c) => c.hideable !== false)
                    .map((c) => (
                      <DropdownMenuCheckboxItem
                        key={c.key}
                        checked={!hiddenKeys?.has(c.key)}
                        onSelect={(e) => e.preventDefault()}
                        onCheckedChange={() => toggleHidden(c.key)}
                      >
                        {c.header}
                      </DropdownMenuCheckboxItem>
                    ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
      )}

      {isLoading ? (
        <TableSkeleton columns={visibleColumns.length + (selectable ? 1 : 0)} />
      ) : isError ? (
        <ErrorState onRetry={onRetry} />
      ) : data.length === 0 ? (
        <EmptyState
          icon={emptyIcon ?? MoreHorizontal}
          title={emptyTitle}
          description={emptyDescription}
        />
      ) : (
        <>
          {/* Table layout — sm and up */}
          <div
            className={cn(
              "hidden rounded-xl border border-border sm:block",
              stickyHeader && "max-h-[32rem] overflow-y-auto",
            )}
          >
            <Table>
              <TableHeader className={cn(stickyHeader && "sticky top-0 z-10 bg-background")}>
                <TableRow>
                  {selectable && (
                    <TableHead className="w-10">
                      <Checkbox
                        checked={allSelected ? true : someSelected ? "indeterminate" : false}
                        onCheckedChange={toggleAll}
                        aria-label="Select all rows"
                      />
                    </TableHead>
                  )}
                  {visibleColumns.map((col) => (
                    <TableHead key={col.key} className={col.className}>
                      {col.sortable ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(col.key)}
                          className="inline-flex items-center gap-1 hover:text-foreground"
                        >
                          {col.header}
                          <SortIcon
                            direction={sort?.key === col.key ? sort.direction : undefined}
                          />
                        </button>
                      ) : (
                        col.header
                      )}
                    </TableHead>
                  ))}
                  {rowActions && <TableHead className="w-10"><span className="sr-only">Actions</span></TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((row) => {
                  const id = getRowId(row);
                  const actions = rowActions?.(row) ?? [];
                  return (
                    <TableRow key={id} data-state={selected.has(id) ? "selected" : undefined}>
                      {selectable && (
                        <TableCell>
                          <Checkbox
                            checked={selected.has(id)}
                            onCheckedChange={() => toggleRow(id)}
                            aria-label="Select row"
                          />
                        </TableCell>
                      )}
                      {visibleColumns.map((col) => (
                        <TableCell key={col.key} className={col.className}>
                          {col.cell(row)}
                        </TableCell>
                      ))}
                      {rowActions && (
                        <TableCell>
                          {actions.length > 0 && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon-sm" aria-label="Row actions">
                                  <MoreHorizontal size={16} />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                {actions.map((action, i) => (
                                  <DropdownMenuItem
                                    key={i}
                                    variant={action.destructive ? "destructive" : "default"}
                                    disabled={action.disabled?.(row)}
                                    onClick={() => action.onClick(row)}
                                  >
                                    {action.label}
                                  </DropdownMenuItem>
                                ))}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Card layout — below sm */}
          <div className="flex flex-col gap-2.5 sm:hidden">
            {data.map((row) => {
              const id = getRowId(row);
              const actions = rowActions?.(row) ?? [];
              return (
                <div
                  key={id}
                  className="rounded-xl border border-border bg-card p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    {selectable && (
                      <Checkbox
                        checked={selected.has(id)}
                        onCheckedChange={() => toggleRow(id)}
                        aria-label="Select row"
                        className="mt-0.5"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      {renderCard ? (
                        renderCard(row)
                      ) : (
                        <dl className="flex flex-col gap-1.5">
                          {visibleColumns.map((col) => (
                            <div key={col.key} className="flex items-baseline justify-between gap-3">
                              <dt className="shrink-0 text-xs text-muted-foreground">
                                {col.header}
                              </dt>
                              <dd className="min-w-0 truncate text-right text-sm text-foreground">
                                {col.cell(row)}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </div>
                    {actions.length > 0 && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label="Row actions">
                            <MoreHorizontal size={16} />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {actions.map((action, i) => (
                            <DropdownMenuItem
                              key={i}
                              variant={action.destructive ? "destructive" : "default"}
                              disabled={action.disabled?.(row)}
                              onClick={() => action.onClick(row)}
                            >
                              {action.label}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <DataTablePagination
            page={page}
            pageSize={pageSize}
            total={total}
            totalPages={totalPages}
            onPageChange={onPageChange}
            onPageSizeChange={onPageSizeChange}
            pageSizeOptions={pageSizeOptions}
          />
        </>
      )}
    </div>
  );
}

function DataTablePagination({
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions,
}: {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions: number[];
}) {
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-muted-foreground">
        {total === 0 ? "No rows" : `${start}–${end} of ${total}`}
      </p>
      <div className="flex items-center gap-3">
        {onPageSizeChange && (
          <Select value={String(pageSize)} onValueChange={(v) => onPageSizeChange(Number(v))}>
            <SelectTrigger size="sm" className="h-7">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pageSizeOptions.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size} / page
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon-sm"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft size={14} />
          </Button>
          <span className="px-1 text-xs tabular-nums text-muted-foreground">
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="icon-sm"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
          >
            <ChevronRight size={14} />
          </Button>
        </div>
      </div>
    </div>
  );
}
