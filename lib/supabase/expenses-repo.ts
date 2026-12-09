import type { Transaction } from "../types";
import { getSupabase } from "./client";

const TABLE = "expenses";
const PAGE = 1000;
const TIMEOUT_MS = 20_000;

/** A hung request must never block the sync queue forever. */
const timeout = () => AbortSignal.timeout(TIMEOUT_MS);

export interface ExpenseRow {
  id: string;
  title: string;
  amount: number | string;
  type: Transaction["type"];
  date: string;
  category: string;
  category_source: Transaction["categorySource"];
  category_status: Transaction["categoryStatus"];
  created_at: string;
  updated_at: string;
  space_id: string | null;
}

export const toRow = (t: Transaction): ExpenseRow => ({
  id: t.id,
  title: t.title,
  amount: t.amount,
  type: t.type,
  date: t.date,
  category: t.category,
  category_source: t.categorySource,
  category_status: t.categoryStatus,
  created_at: new Date(t.createdAt).toISOString(),
  updated_at: new Date(t.updatedAt).toISOString(),
  space_id: t.spaceId,
});

export const fromRow = (r: ExpenseRow): Transaction => ({
  id: r.id,
  title: r.title,
  amount: Number(r.amount),
  type: r.type,
  date: r.date,
  category: r.category,
  categorySource: r.category_source,
  categoryStatus: r.category_status,
  createdAt: Date.parse(r.created_at),
  updatedAt: Date.parse(r.updated_at),
  spaceId: r.space_id ?? null,
});

const db = () => {
  const client = getSupabase();
  if (!client) throw new Error("Cloud sync is not configured");
  return client.from(TABLE);
};

/** All of the signed-in user's expenses (RLS limits rows to the user). */
export const fetchAll = async (): Promise<Transaction[]> => {
  const rows: ExpenseRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db()
      .select("*")
      .order("date", { ascending: false })
      .order("id")
      .range(from, from + PAGE - 1)
      .abortSignal(timeout());
    if (error) throw new Error(error.message);
    rows.push(...(data as ExpenseRow[]));
    if (data.length < PAGE) break;
  }
  return rows.map(fromRow);
};

export const upsertMany = async (txs: Transaction[]) => {
  if (!txs.length) return;
  const { error } = await db().upsert(txs.map(toRow)).abortSignal(timeout());
  if (error) throw new Error(error.message);
};

export const deleteMany = async (ids: string[]) => {
  if (!ids.length) return;
  const { error } = await db().delete().in("id", ids).abortSignal(timeout());
  if (error) throw new Error(error.message);
};
