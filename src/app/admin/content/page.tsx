import Link from "next/link";
import { and, eq, count, desc, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { contentItems } from "@/db/schema/content";
import {
  CONTENT_ITEM_STATUSES,
  MODULES,
  VALID_RIGHTS_REVIEW_STATUSES,
} from "@/db/enums";

const PAGE_SIZE = 50;

type SearchParams = Record<string, string | string[] | undefined>;

function pickFilter<T extends string>(
  raw: string | string[] | undefined,
  allowed: readonly T[],
): T | null {
  const v = typeof raw === "string" ? raw : Array.isArray(raw) ? raw[0] : undefined;
  if (!v) return null;
  return (allowed as readonly string[]).includes(v) ? (v as T) : null;
}

export default async function AdminContentPage(
  { searchParams }: { searchParams: Promise<SearchParams> },
) {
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
      <h2 className="text-xl font-semibold">Content items</h2>
      <p className="mt-1 text-sm text-gray-600">
        {total} item{total === 1 ? "" : "s"}{whereExpr ? " matching filters" : ""}.
      </p>

      <form className="mt-4 flex flex-wrap items-end gap-3 text-sm" method="get">
        <FilterSelect name="module" label="Module" value={moduleFilter} options={MODULES} />
        <FilterSelect name="status" label="Status" value={statusFilter} options={CONTENT_ITEM_STATUSES} />
        <FilterSelect name="rights" label="Rights" value={rightsFilter} options={VALID_RIGHTS_REVIEW_STATUSES} />
        <button type="submit" className="rounded bg-black px-3 py-1 text-white">Apply</button>
        <Link href="/admin/content" className="text-xs underline">Reset</Link>
      </form>

      <table className="mt-6 w-full border-collapse text-sm" data-testid="content-table">
        <thead>
          <tr className="border-b text-left">
            <th className="py-2 pr-3">External ID</th>
            <th className="py-2 pr-3">Module</th>
            <th className="py-2 pr-3">Status</th>
            <th className="py-2 pr-3">Rights</th>
            <th className="py-2 pr-3">Difficulty</th>
            <th className="py-2 pr-3">Source ref</th>
            <th className="py-2 pr-3"></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b" data-testid={`row-${r.externalId}`}>
              <td className="py-1 pr-3 font-mono text-xs">{r.externalId}</td>
              <td className="py-1 pr-3">{r.module}</td>
              <td className="py-1 pr-3" data-testid={`status-${r.externalId}`}>{r.status}</td>
              <td className="py-1 pr-3" data-testid={`rights-${r.externalId}`}>{r.rightsReviewStatus}</td>
              <td className="py-1 pr-3">{r.difficultyBand}</td>
              <td className="py-1 pr-3 text-xs text-gray-600">{r.sourcePaperRef ?? "—"}</td>
              <td className="py-1 pr-3">
                <Link href={`/admin/content/${r.id}`} className="text-xs underline">Open</Link>
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={7} className="py-6 text-center text-gray-500">
                No items match.
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {totalPages > 1 && (
        <div className="mt-4 text-sm text-gray-600">
          Page {page} of {totalPages}
        </div>
      )}
    </div>
  );
}

function FilterSelect<T extends string>(
  { name, label, value, options }: {
    name: string;
    label: string;
    value: T | null;
    options: readonly T[];
  },
) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-gray-600">{label}</span>
      <select
        name={name}
        defaultValue={value ?? ""}
        className="mt-1 rounded border border-gray-300 px-2 py-1"
      >
        <option value="">— any —</option>
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}
