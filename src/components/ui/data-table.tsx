import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from './table'
import { Pagination } from './pagination'
import type { PaginationMetadata } from '@/types'
import { LayoutGrid, List, Loader2 } from 'lucide-react'
import { Fragment, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

import { tr } from '@/lib/i18n'

interface DataTableProps<TData, TValue> {
  columns: Array<ColumnDef<TData, TValue>>
  data: Array<TData>
  pagination?: PaginationMetadata
  onPageChange: (page: number) => void
  onPageSizeChange: (pageSize: number) => void
  isLoading?: boolean
  selectedRowIds?: Array<string>
  onRowSelectionChange?: (selectedIds: Array<string>) => void
  /** Adds a table / grid switch (grid first). The choice is remembered per list (storageKey). */
  grid?: { render: (row: TData) => ReactNode; storageKey: string }
}

/** Grid pages hold more: 6 tiny tiles a row on phones, 3–6 cards on bigger screens. */
const GRID_PAGE_SIZE = 30

function useView(storageKey?: string) {
  const key = storageKey ? `schola:view:${storageKey}` : ''
  // Lists with a grid open in the grid until the user picks the table.
  const [view, setView] = useState<'table' | 'grid'>(() => {
    if (!key) return 'table'
    try {
      return localStorage.getItem(key) === 'table' ? 'table' : 'grid'
    } catch {
      return 'grid'
    }
  })
  const change = (v: 'table' | 'grid') => {
    setView(v)
    try {
      if (key) localStorage.setItem(key, v)
    } catch {
      /* private mode: just not remembered */
    }
  }
  return [view, change] as const
}

export function DataTable<TData, TValue>({
  columns,
  data,
  pagination,
  onPageChange,
  onPageSizeChange,
  isLoading,
  selectedRowIds,
  onRowSelectionChange,
  grid,
}: DataTableProps<TData, TValue>) {
  const [view, setView] = useView(grid?.storageKey)
  const showGrid = !!grid && view === 'grid'

  // Opening in grid view: fill the page (once), so phones get full rows.
  const bumped = useRef(false)
  useEffect(() => {
    if (!showGrid || bumped.current || !pagination) return
    bumped.current = true
    if (pagination.limit < GRID_PAGE_SIZE) onPageSizeChange(GRID_PAGE_SIZE)
  }, [showGrid, pagination, onPageSizeChange])

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    state: {
      rowSelection: selectedRowIds
        ? Object.fromEntries(selectedRowIds.map((id) => [id, true]))
        : {},
    },
    onRowSelectionChange: (updater) => {
      if (onRowSelectionChange) {
        const currentSelection = selectedRowIds
          ? Object.fromEntries(selectedRowIds.map((id) => [id, true]))
          : {}
        const nextSelection =
          typeof updater === 'function' ? updater(currentSelection) : updater
        onRowSelectionChange(Object.keys(nextSelection))
      }
    },
    getRowId: (row: any) => row.id,
  })

  const rows = table.getRowModel().rows

  const toggle = grid ? (
    <div className="flex justify-end">
      <div className="inline-flex rounded-md border bg-card p-0.5" role="group" aria-label={tr('View')}>
        {(['table', 'grid'] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setView(v)}
            aria-pressed={view === v}
            title={v === 'table' ? tr('Table view') : tr('Grid view')}
            className={cn(
              'flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors',
              view === v ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {v === 'table' ? <List className="size-3.5" /> : <LayoutGrid className="size-3.5" />}
            <span className="hidden sm:inline">{v === 'table' ? tr('Table') : tr('Grid')}</span>
          </button>
        ))}
      </div>
    </div>
  ) : null

  const pager = pagination ? (
    <Pagination
      currentPage={pagination.page}
      totalPages={pagination.totalPages}
      pageSize={pagination.limit}
      totalCount={pagination.totalDocs}
      onPageChange={onPageChange}
      onPageSizeChange={onPageSizeChange}
    />
  ) : null

  if (showGrid) {
    return (
      <div className="flex w-full flex-col gap-3">
        {toggle}
        <div className="rounded-sm border border-border bg-card p-2 sm:bg-transparent sm:border-0 sm:p-0">
          {isLoading ? (
            <div className="flex h-64 flex-col items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <span className="text-sm font-medium">{tr('Loading data...')}</span>
            </div>
          ) : rows.length ? (
            <div className="grid grid-cols-5 gap-x-1 gap-y-2 min-[400px]:grid-cols-6 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
              {rows.map((row) => (
                <Fragment key={row.id}>{grid.render(row.original)}</Fragment>
              ))}
            </div>
          ) : (
            <div className="flex h-64 flex-col items-center justify-center text-center text-muted-foreground">
              <p className="text-sm font-medium">{tr('No results found.')}</p>
              <p className="text-xs">{tr('Try adjusting your filters or search terms.')}</p>
            </div>
          )}
        </div>
        {pager ? <div className="overflow-hidden rounded-sm border border-border bg-card">{pager}</div> : null}
      </div>
    )
  }

  return (
    <div className="flex w-full flex-col gap-3">
    {toggle}
    <div className="flex flex-col w-full overflow-hidden border border-border rounded-sm bg-card">
      <div className="overflow-auto">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow
                key={headerGroup.id}
                className="bg-muted/50 border-b border-border"
              >
                {headerGroup.headers.map((header) => {
                  return (
                    <TableHead
                      key={header.id}
                      className="text-foreground font-semibold px-4 py-3"
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                    </TableHead>
                  )
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-64 text-center"
                >
                  <div className="flex flex-col items-center justify-center gap-2 text-muted-foreground">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <span className="text-sm font-medium">{tr('Loading data...')}</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : rows.length ? (
              rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() && 'selected'}
                  className="hover:bg-muted/30 transition-colors border-b border-border last:border-0"
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className="px-4 py-3 text-[13px] text-foreground/80"
                    >
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-64 text-center text-muted-foreground"
                >
                  <p className="text-sm font-medium">{tr('No results found.')}</p>
                  <p className="text-xs">
                    {tr('Try adjusting your filters or search terms.')}
                  </p>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {pager}
    </div>
    </div>
  )
}

