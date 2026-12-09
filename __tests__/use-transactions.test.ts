import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Transaction } from "@/lib/types";

vi.mock("@/lib/supabase/expenses-repo", () => ({ fetchAll: vi.fn(), upsertMany: vi.fn(), deleteMany: vi.fn() }));
vi.mock("@/lib/ai-client", () => ({ categorizeRemote: vi.fn() }));

import { useTransactions } from "@/hooks/use-transactions";
import * as ai from "@/lib/ai-client";
import * as repo from "@/lib/supabase/expenses-repo";

const input = { title: "Swiggy", amount: 200, type: "expense" as const, date: "2026-11-30" };
const row = (id: string): Transaction => ({
  id, title: id, amount: 10, type: "expense", date: "2026-11-01", category: "other",
  categorySource: "keyword", categoryStatus: "done", createdAt: 1, updatedAt: 1, spaceId: null,
});

type Props = Parameters<typeof useTransactions>[0];
const setup = (props: Partial<Props> = {}) => {
  const onError = vi.fn();
  const hook = renderHook((p: Props) => useTransactions(p), {
    initialProps: { userId: "u1", cloud: true, getToken: async () => "tok", onError, ...props },
  });
  return { ...hook, onError };
};
const flushed = () => vi.mocked(repo.upsertMany).mock.calls.flatMap((c) => c[0]);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(repo.fetchAll).mockResolvedValue([]);
  vi.mocked(repo.upsertMany).mockResolvedValue();
  vi.mocked(repo.deleteMany).mockResolvedValue();
  vi.mocked(ai.categorizeRemote).mockResolvedValue(null);
});

it("device-only mode works without a backend", async () => {
  const { result } = setup({ userId: "local", cloud: false });
  expect(result.current.sync).toBe("local");
  act(() => void result.current.addTransaction(input));
  expect(result.current.transactions[0].category).toBe("food");
  await waitFor(() => expect(result.current.transactions[0].categoryStatus).toBe("done"));
  expect(ai.categorizeRemote).not.toHaveBeenCalled();
  expect(repo.upsertMany).not.toHaveBeenCalled();
});

describe("cloud mode", () => {
  it("shows entries instantly, then saves in the background", async () => {
    vi.mocked(repo.fetchAll).mockResolvedValue([row("r1")]);
    const { result } = setup();
    await waitFor(() => expect(result.current.sync).toBe("saved"));
    act(() => void result.current.addTransaction({ ...input, category: "food" }));
    expect(result.current.transactions).toHaveLength(2);
    expect(result.current.sync).toBe("saving");
    await waitFor(() => expect(result.current.sync).toBe("saved"));
    expect(flushed()[0]).toMatchObject({ title: "Swiggy", category: "food" });
  });

  it("applies the AI category in the background and ignores stale answers", async () => {
    const resolvers: ((v: string | null) => void)[] = [];
    vi.mocked(ai.categorizeRemote).mockImplementation(() => new Promise((r) => resolvers.push(r)));
    const { result } = setup();
    await waitFor(() => expect(result.current.sync).toBe("saved"));
    let tx!: Transaction;
    act(() => void (tx = result.current.addTransaction({ ...input, title: "Thing" })));
    await waitFor(() => expect(resolvers).toHaveLength(1));
    act(() => result.current.updateTransaction(tx.id, { ...input, title: "Rent", category: "" }));
    await act(async () => resolvers[0]("shopping"));
    expect(result.current.transactions[0].category).not.toBe("shopping");
    await waitFor(() => expect(resolvers).toHaveLength(2));
    await act(async () => resolvers[1]("rent"));
    expect(result.current.transactions[0]).toMatchObject({ title: "Rent", category: "rent", categorySource: "ai" });
    await waitFor(() => expect(flushed()).toContainEqual(expect.objectContaining({ category: "rent", categoryStatus: "done" })));
  });

  it("never sends manual categories to AI; delete + undo sends only the upsert", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.sync).toBe("saved"));
    let tx!: Transaction;
    act(() => void (tx = result.current.addTransaction({ ...input, category: "gifts" })));
    let removed: Transaction | null = null;
    act(() => void (removed = result.current.removeTransaction(tx.id)));
    act(() => result.current.restoreTransaction(removed!));
    await waitFor(() => expect(result.current.sync).toBe("saved"));
    expect(ai.categorizeRemote).not.toHaveBeenCalled();
    expect(repo.deleteMany).not.toHaveBeenCalledWith([tx.id]);
    expect(result.current.transactions.map((t) => t.id)).toEqual([tx.id]);
  });

  it("keeps offline changes and pushes them once a load succeeds", async () => {
    vi.mocked(repo.fetchAll).mockRejectedValueOnce(new Error("Failed to fetch"));
    const { result, onError } = setup();
    await waitFor(() => expect(result.current.sync).toBe("error"));
    expect(onError).toHaveBeenCalledTimes(1);
    act(() => void result.current.addTransaction({ ...input, category: "food" }));
    expect(JSON.parse(localStorage.getItem("et.v2.u1")!).outbox).toHaveLength(1);
    vi.mocked(repo.fetchAll).mockResolvedValue([row("server1")]);
    act(() => result.current.retrySync());
    await waitFor(() => expect(result.current.sync).toBe("saved"));
    expect(result.current.transactions.map((t) => t.title).sort()).toEqual(["Swiggy", "server1"]);
    expect(JSON.parse(localStorage.getItem("et.v2.u1")!).outbox).toEqual([]);
  });

  it("shows cached data instantly and keeps users separate", async () => {
    localStorage.setItem("et.v2.u1", JSON.stringify({ transactions: [row("cached")], outbox: [] }));
    vi.mocked(repo.fetchAll).mockReturnValueOnce(new Promise(() => {}));
    const { result, rerender } = setup();
    expect(result.current.transactions.map((t) => t.id)).toEqual(["cached"]);
    expect(result.current.sync).toBe("loading");

    vi.mocked(repo.fetchAll).mockResolvedValue([row("acct")]);
    rerender({ userId: "u2", cloud: true, getToken: async () => "t2", onError: vi.fn() });
    await waitFor(() => expect(result.current.transactions.map((t) => t.id)).toEqual(["acct"]));
    act(() => void result.current.importTransactions([row("guest")]));
    expect(result.current.transactions).toHaveLength(2);
    expect(result.current.transactions[0].id).not.toBe("guest");
  });
});

describe("spaces", () => {
  it("removeSpaceTransactions deletes only that space's entries", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.sync).toBe("saved"));
    act(() => {
      result.current.addTransaction({ ...input, category: "food" });
      result.current.addTransaction({ ...input, category: "food", spaceId: "trip" });
      result.current.addTransaction({ ...input, category: "food", spaceId: "trip" });
    });
    let n = 0;
    act(() => void (n = result.current.removeSpaceTransactions("trip")));
    expect(n).toBe(2);
    expect(result.current.transactions.map((t) => t.spaceId)).toEqual([null]);
    await waitFor(() => expect(result.current.sync).toBe("saved"));
    expect(vi.mocked(repo.deleteMany).mock.calls.flatMap((c) => c[0])).toHaveLength(2);
  });

  it("importTransactions moves guest entries into the new space ids", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.sync).toBe("saved"));
    const guest = [
      { ...row("g1"), spaceId: "old" },
      { ...row("g2"), spaceId: "lost" },
      { ...row("g3"), spaceId: null },
    ];
    act(() => void result.current.importTransactions(guest, new Map([["old", "new"]])));
    expect(result.current.transactions.map((t) => t.spaceId)).toEqual(["new", null, null]);
  });
});
