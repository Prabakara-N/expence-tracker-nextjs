export type TxType = "income" | "expense";
export type CategorySource = "keyword" | "ai" | "manual";
export type CategoryStatus = "pending" | "done";

export interface Transaction {
  id: string;
  title: string;
  /** Always positive; `type` says which way the money went. */
  amount: number;
  type: TxType;
  /** Local date, "YYYY-MM-DD". */
  date: string;
  category: string;
  categorySource: CategorySource;
  categoryStatus: CategoryStatus;
  createdAt: number;
  updatedAt: number;
  /** null = Personal; otherwise the Space it belongs to. */
  spaceId: string | null;
}

export interface TransactionInput {
  title: string;
  amount: number | string;
  type: TxType;
  date: string;
  /** "" = let the app decide (keyword now, AI later). */
  category?: string;
  spaceId?: string | null;
}

export type SpaceKind = "trip" | "family" | "friends" | "custom";

/** A separate ledger (trip, family, friends…). Personal is implicit: spaceId = null. */
export interface Space {
  id: string;
  name: string;
  kind: SpaceKind;
  emoji: string;
  /** Trip only: the planned total budget. */
  budget: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface SpaceInput {
  name: string;
  kind: SpaceKind;
  emoji?: string;
  budget?: number | string | null;
}

export type SpaceOutboxOp =
  | { seq: number; kind: "upsert"; space: Space }
  | { seq: number; kind: "delete"; id: string };

export type NewSpaceOutboxOp =
  | { kind: "upsert"; space: Space }
  | { kind: "delete"; id: string };

export interface Category {
  id: string;
  label: string;
  icon: string;
  color: string;
}

export type PeriodId = "week" | "month" | "3m" | "6m" | "1y";

export interface Bucket {
  key: string;
  label: string;
  start: string;
  end: string;
}

export interface PeriodRange {
  start: string;
  end: string;
  label: string;
  buckets: Bucket[];
}

export type OutboxOp =
  | { seq: number; kind: "upsert"; tx: Transaction }
  | { seq: number; kind: "delete"; id: string };

export type NewOutboxOp =
  | { kind: "upsert"; tx: Transaction }
  | { kind: "delete"; id: string };

export type SyncStatus = "local" | "loading" | "saving" | "saved" | "offline" | "error";
