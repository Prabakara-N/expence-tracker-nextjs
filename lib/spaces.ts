import { CACHE_PREFIX, MAX_AMOUNT } from "./constants";
import { readJSON, removeKey, writeJSON } from "./storage";
import type {
  NewSpaceOutboxOp,
  Space,
  SpaceInput,
  SpaceKind,
  SpaceOutboxOp,
  SyncStatus,
  Transaction,
} from "./types";

/** Short enough to show in full in the header on a phone. */
export const MAX_SPACE_NAME = 20;

export interface SpaceKindInfo {
  id: SpaceKind;
  label: string;
  emoji: string;
  hint: string;
}

export const SPACE_KINDS: SpaceKindInfo[] = [
  { id: "trip", label: "Trip", emoji: "✈️", hint: "Set a budget and see how much is left" },
  { id: "family", label: "Family", emoji: "👨‍👩‍👧", hint: "What you spend on family" },
  { id: "friends", label: "Friends", emoji: "🍻", hint: "Outings and treats with friends" },
  { id: "custom", label: "Other", emoji: "📍", hint: "A place (city, hometown, flat), a project, anything to keep apart" },
];

export const PERSONAL = { name: "Personal", emoji: "👤" } as const;

/** Special view id: every entry from every space. */
export const ALL_SPACES = "all";

export const kindInfo = (kind: SpaceKind): SpaceKindInfo => SPACE_KINDS.find((k) => k.id === kind) ?? SPACE_KINDS[3];

const isKind = (k: unknown): k is SpaceKind => SPACE_KINDS.some((x) => x.id === k);

const emptyBudget = (b: SpaceInput["budget"]) => b === null || b === undefined || String(b).trim() === "";

/** Returns a user-facing error message, or null when valid. */
export const validateSpaceInput = ({ name, kind, budget }: SpaceInput): string | null => {
  const clean = String(name ?? "").trim();
  if (!clean) return "Please give the space a name";
  if (clean.length > MAX_SPACE_NAME) return `Keep the name under ${MAX_SPACE_NAME} characters`;
  if (!isKind(kind)) return "Please pick a type";
  if (kind !== "trip" || emptyBudget(budget)) return null;
  const n = Number(budget);
  if (!Number.isFinite(n) || n <= 0) return "Budget should be a number above 0";
  if (n > MAX_AMOUNT) return "That budget looks too large";
  return null;
};

/** The budget is trip-only; it is dropped for other kinds. */
export const buildSpace = (
  { name, kind, emoji, budget }: SpaceInput,
  base: Partial<Pick<Space, "id" | "createdAt">> = {}
): Space => {
  const now = Date.now();
  return {
    id: base.id ?? crypto.randomUUID(),
    createdAt: base.createdAt ?? now,
    updatedAt: now,
    name: name.trim(),
    kind,
    emoji: emoji?.trim() || kindInfo(kind).emoji,
    budget: kind === "trip" && !emptyBudget(budget) ? Math.round(Number(budget) * 100) / 100 : null,
  };
};

/** Drops anything that isn't a usable space and repairs optional fields. */
export const sanitizeSpaces = (list: unknown): Space[] => {
  if (!Array.isArray(list)) return [];
  return list
    .filter((s): s is Space => !!s && typeof s.id === "string" && typeof s.name === "string" && isKind(s.kind))
    .map(({ id, name, kind, emoji, budget, createdAt, updatedAt }) => ({
      id,
      name,
      kind,
      emoji: typeof emoji === "string" && emoji ? emoji : kindInfo(kind).emoji,
      budget: Number.isFinite(budget) && (budget as number) > 0 ? budget : null,
      createdAt,
      updatedAt,
    }));
};

// ─── Device cache ───
const spacesKey = (userId: string) => `${CACHE_PREFIX}spaces.${userId}`;
const activeKey = (userId: string) => `${CACHE_PREFIX}active-space.${userId}`;

export const loadSpacesCache = (userId: string): { spaces: Space[]; outbox: SpaceOutboxOp[] } => {
  const cache = readJSON<{ spaces?: unknown; outbox?: unknown } | null>(spacesKey(userId), null);
  return {
    spaces: sanitizeSpaces(cache?.spaces),
    outbox: Array.isArray(cache?.outbox) ? (cache.outbox as SpaceOutboxOp[]).filter((o) => o?.seq) : [],
  };
};

export const saveSpacesCache = (userId: string, spaces: Space[], outbox: SpaceOutboxOp[]) =>
  writeJSON(spacesKey(userId), { spaces, outbox });

export const clearSpacesCache = (userId: string) => {
  removeKey(spacesKey(userId));
  removeKey(activeKey(userId));
};

/** The space the user last looked at (null = Personal). */
export const loadActiveSpace = (userId: string): string | null => readJSON<string | null>(activeKey(userId), null);

export const saveActiveSpace = (userId: string, spaceId: string | null) =>
  spaceId ? writeJSON(activeKey(userId), spaceId) : removeKey(activeKey(userId));

// ─── Outbox (pending changes not yet on the server) ───
const opId = (op: NewSpaceOutboxOp) => (op.kind === "upsert" ? op.space.id : op.id);

export const enqueueSpaceOp = (outbox: SpaceOutboxOp[], op: NewSpaceOutboxOp, seq: number): SpaceOutboxOp[] => [
  ...outbox.filter((o) => opId(o) !== opId(op)),
  { ...op, seq } as SpaceOutboxOp,
];

export const applySpaceOutbox = (rows: Space[], outbox: SpaceOutboxOp[]): Space[] => {
  const byId = new Map(rows.map((r) => [r.id, r]));
  outbox.forEach((op) => {
    if (op.kind === "upsert") byId.set(op.space.id, op.space);
    else byId.delete(op.id);
  });
  return [...byId.values()];
};

// ─── Views ───
/**
 * Entries of one space; null = Personal (including old entries saved before spaces existed).
 * With knownIds, entries of a space that no longer exists (deleted on another device)
 * count as Personal so they never vanish.
 */
export const filterBySpace = (
  list: Transaction[],
  spaceId: string | null,
  knownIds?: ReadonlySet<string>
): Transaction[] =>
  list.filter((t) => {
    const own = t.spaceId && (!knownIds || knownIds.has(t.spaceId)) ? t.spaceId : null;
    return own === spaceId;
  });

const SYNC_PRIORITY: SyncStatus[] = ["error", "offline", "loading", "saving", "saved", "local"];

/** One status for the header when several things sync at once. */
export const combineSync = (a: SyncStatus, b: SyncStatus): SyncStatus =>
  SYNC_PRIORITY.indexOf(a) <= SYNC_PRIORITY.indexOf(b) ? a : b;

export interface SpaceTotal {
  /** null = Personal. */
  id: string | null;
  name: string;
  emoji: string;
  spent: number;
  count: number;
  percent: number;
}

/**
 * Spending per space, biggest first; spaces with no spending are left out.
 * Entries of a space that no longer exists count as Personal.
 */
export const getSpaceBreakdown = (list: Transaction[], spaces: Space[]): SpaceTotal[] => {
  const known = new Map(spaces.map((s) => [s.id, s]));
  const totals = new Map<string | null, { spent: number; count: number }>();
  list
    .filter((t) => t.type === "expense")
    .forEach((t) => {
      const key = t.spaceId && known.has(t.spaceId) ? t.spaceId : null;
      const cur = totals.get(key) ?? { spent: 0, count: 0 };
      totals.set(key, { spent: cur.spent + t.amount, count: cur.count + 1 });
    });
  const all = [...totals.values()].reduce((s, t) => s + t.spent, 0);
  return [...totals.entries()]
    .map(([id, t]) => {
      const space = id ? known.get(id) : undefined;
      return {
        id,
        name: space?.name ?? PERSONAL.name,
        emoji: space?.emoji ?? PERSONAL.emoji,
        spent: t.spent,
        count: t.count,
        percent: all > 0 ? (t.spent / all) * 100 : 0,
      };
    })
    .sort((a, b) => b.spent - a.spent);
};
