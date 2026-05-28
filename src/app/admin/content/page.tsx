import Link from "next/link";
import { and, eq, count, desc, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { contentItems } from "@/db/schema/content";
import {
  CONTENT_ITEM_STATUSES,
  MODULES,
  VALID_RIGHTS_REVIEW_STATUSES,
} from "@/db/enums";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

const PAGE_SIZE = 50;

const NATIVE_SELECT_CLASSES =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

type SearchParams = Record<string, string | string[] | undefined>;

function pickFilter<T extends string>(
  raw: string | string[] | undefined,
  allowed: readonly T[],
): T | null {
  const v = typeof raw === "string" ? raw : Array.isArray(raw) ? raw[0] : undefined;
  if (!v) return null;
  return (allowed as readonly string[]).includes(v) ? (v as T) : null;
}

export default async function AdminContentPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;

  const moduleFilter = pickFilter(sp.module, MODULES);
  const statusFilter = pickFilter(sp.status, CONTENT_ITEM_STATUSES);
  const rightsFilter = pickFilter(sp.rights, VALID_RIGHTS_REVIEW_STATUSES);
  const page = Math.max(1, Number(sp.page) || 1);

  const filters: SQL[] = [];
  if (moduleFilter) filters.push(eq(contentItems.module, moduleFilter));
  if (statusFilter) filters.push(eq(contentItems.status, statusFilter));
  if (rightsFilter) filters.push(eq(contentItems.rightsReviewStatus, rightsFilter));
  const whereExpr = filters.length > 0 ? and(...filters) : undefined;

  const totalRows = await db
    .select({ total: count() })
    .from(contentItems)
    .where(whereExpr);
  const total = totalRows[0]?.total ?? 0;

  const rows = await db
    .select({
      id: contentItems.id,
      externalId: contentItems.externalId,
      module: contentItems.module,
      status: contentItems.status,
      rightsReviewStatus: contentItems.rightsReviewStatus,
      difficultyBand: contentItems.difficultyBand,
      sourcePaperRef: contentItems.sourcePaperRef,
      updatedAt: contentItems.updatedAt,
    })
    .from(contentItems)
    .where(whereExpr)
    .orderBy(desc(contentItems.updatedAt))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);

  const totalPages = Math.max(1, Math.ceil((total ?? 0) / PAGE_SIZE));

  return (
    <div>
      <header>
        <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
          Admin
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
          Content items
        </h1>
        <p className="mt-1 text-sm text-text-muted">
          <span className="tabular-nums">{total}</span> item{total === 1 ? "" : "s"}
          {whereExpr ? " matching filters" : ""}.
        </p>
      </header>

      <Card className="mt-6 gap-0">
        <form
          className="flex flex-wrap items-end gap-3 px-4 py-4 sm:px-6 sm:py-5"
          method="get"
        >
          <FilterSelect name="module" label="Module" value={moduleFilter} options={MODULES} />
          <FilterSelect
            name="status"
            label="Status"
            value={statusFilter}
            options={CONTENT_ITEM_STATUSES}
          />
          <FilterSelect
            name="rights"
            label="Rights"
            value={rightsFilter}
            options={VALID_RIGHTS_REVIEW_STATUSES}
          />
          <Button type="submit" size="sm">
            Apply
          </Button>
          <Link
            href="/admin/content"
            className="text-xs font-medium text-text-muted hover:text-text"
          >
            Reset
          </Link>
        </form>
      </Card>

      <Card className="mt-4 gap-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="content-table">
            <thead className="bg-surface-muted text-xs uppercase tracking-wide text-text-subtle">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold">External ID</th>
                <th className="px-4 py-2.5 text-left font-semibold">Module</th>
                <th className="px-4 py-2.5 text-left font-semibold">Status</th>
                <th className="px-4 py-2.5 text-left font-semibold">Rights</th>
                <th className="px-4 py-2.5 text-left font-semibold">Difficulty</th>
                <th className="px-4 py-2.5 text-left font-semibold">Source</th>
                <th className="px-4 py-2.5 text-left font-semibold"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr
                  key={r.id}
                  data-testid={`row-${r.externalId}`}
                  className="hover:bg-surface-muted/40"
                >
                  <td className="px-4 py-2 font-mono text-xs text-text">{r.externalId}</td>
                  <td className="px-4 py-2 text-text-muted">{r.module}</td>
                  <td className="px-4 py-2" data-testid={`status-${r.externalId}`}>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {r.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-2" data-testid={`rights-${r.externalId}`}>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {r.rightsReviewStatus}
                    </Badge>
                  </td>
                  <td className="px-4 py-2 text-text-muted">{r.difficultyBand}</td>
                  <td className="px-4 py-2 text-xs text-text-subtle">
                    {r.sourcePaperRef ?? "—"}
                  </td>
                  <td className="px-4 py-2">
                    <Link
                      href={`/admin/content/${r.id}`}
                      className="text-xs font-medium text-brand-400 hover:underline"
                    >
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-text-subtle">
                    No items match.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      {totalPages > 1 ? (
        <p className="mt-4 text-sm text-text-muted">
          Page <span className="tabular-nums font-medium text-text">{page}</span> of{" "}
          <span className="tabular-nums">{totalPages}</span>
        </p>
      ) : null}
    </div>
  );
}

function FilterSelect<T extends string>({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value: T | null;
  options: readonly T[];
}) {
  const id = `admin-filter-${name}`;
  return (
    <div className="min-w-40 space-y-1.5">
      <Label htmlFor={id} className="text-xs text-text-muted">
        {label}
      </Label>
      <select
        id={id}
        name={name}
        defaultValue={value ?? ""}
        className={NATIVE_SELECT_CLASSES}
      >
        <option value="">— any —</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );
}
