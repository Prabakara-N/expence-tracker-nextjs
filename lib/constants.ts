import type { PeriodId } from "./types";

export const CACHE_PREFIX = "et.v2.";
export const LOCAL_USER_ID = "local";

export const PERIODS: { id: PeriodId; label: string }[] = [
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "3m", label: "3M" },
  { id: "6m", label: "6M" },
  { id: "1y", label: "1Y" },
];

export const AI_TIMEOUT_MS = 15_000;
export const SYNC_DEBOUNCE_MS = 600;
export const SYNC_RETRY_MS = 15_000;
export const REFRESH_MIN_GAP_MS = 30_000;
export const MAX_PARALLEL_CATEGORIZATIONS = 3;
export const MAX_TITLE_LENGTH = 80;
export const MAX_AMOUNT = 1e10;
