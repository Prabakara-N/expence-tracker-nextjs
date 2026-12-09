import type { Space } from "../types";
import { getSupabase } from "./client";

const TABLE = "spaces";
const TIMEOUT_MS = 20_000;

const timeout = () => AbortSignal.timeout(TIMEOUT_MS);

export interface SpaceRow {
  id: string;
  name: string;
  kind: Space["kind"];
  emoji: string;
  budget: number | string | null;
  created_at: string;
  updated_at: string;
}

export const toRow = (s: Space): SpaceRow => ({
  id: s.id,
  name: s.name,
  kind: s.kind,
  emoji: s.emoji,
  budget: s.budget,
  created_at: new Date(s.createdAt).toISOString(),
  updated_at: new Date(s.updatedAt).toISOString(),
});

export const fromRow = (r: SpaceRow): Space => ({
  id: r.id,
  name: r.name,
  kind: r.kind,
  emoji: r.emoji,
  budget: r.budget === null || r.budget === undefined ? null : Number(r.budget),
  createdAt: Date.parse(r.created_at),
  updatedAt: Date.parse(r.updated_at),
});

const db = () => {
  const client = getSupabase();
  if (!client) throw new Error("Cloud sync is not configured");
  return client.from(TABLE);
};

/** The signed-in user's spaces (RLS limits rows to the user). A user has only a handful. */
export const fetchAll = async (): Promise<Space[]> => {
  const { data, error } = await db().select("*").order("created_at").abortSignal(timeout());
  if (error) throw new Error(error.message);
  return (data as SpaceRow[]).map(fromRow);
};

export const upsertMany = async (spaces: Space[]) => {
  if (!spaces.length) return;
  const { error } = await db().upsert(spaces.map(toRow)).abortSignal(timeout());
  if (error) throw new Error(error.message);
};

export const deleteMany = async (ids: string[]) => {
  if (!ids.length) return;
  const { error } = await db().delete().in("id", ids).abortSignal(timeout());
  if (error) throw new Error(error.message);
};
