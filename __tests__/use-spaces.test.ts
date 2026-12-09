import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/spaces-repo", () => ({ fetchAll: vi.fn(), upsertMany: vi.fn(), deleteMany: vi.fn() }));

import { useSpaces } from "@/hooks/use-spaces";
import { buildSpace, loadSpacesCache } from "@/lib/spaces";
import * as repo from "@/lib/supabase/spaces-repo";
import type { Space } from "@/lib/types";

const trip = { name: "Goa", kind: "trip" as const, budget: 1000 };

type Props = Parameters<typeof useSpaces>[0];
const setup = (props: Partial<Props> = {}) => {
  const onError = vi.fn();
  const hook = renderHook((p: Props) => useSpaces(p), {
    initialProps: { userId: "u1", cloud: true, onError, ...props },
  });
  return { ...hook, onError };
};
const upserted = () => vi.mocked(repo.upsertMany).mock.calls.flatMap((c) => c[0]);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  vi.mocked(repo.fetchAll).mockResolvedValue([]);
  vi.mocked(repo.upsertMany).mockResolvedValue();
  vi.mocked(repo.deleteMany).mockResolvedValue();
});

it("device-only mode keeps spaces on the device", () => {
  const { result } = setup({ userId: "local", cloud: false });
  expect(result.current.sync).toBe("local");
  act(() => void result.current.addSpace(trip));
  expect(result.current.spaces).toHaveLength(1);
  expect(loadSpacesCache("local").spaces).toHaveLength(1);
  expect(repo.upsertMany).not.toHaveBeenCalled();
});

describe("cloud mode", () => {
  it("adds, edits and removes spaces, syncing in the background", async () => {
    const server = buildSpace({ name: "Family", kind: "family" });
    vi.mocked(repo.fetchAll).mockResolvedValue([server]);
    const { result } = setup();
    await waitFor(() => expect(result.current.sync).toBe("saved"));
    expect(result.current.spaces.map((s) => s.name)).toEqual(["Family"]);

    let s!: Space;
    act(() => void (s = result.current.addSpace(trip)));
    expect(result.current.spaces.map((x) => x.name)).toEqual(["Family", "Goa"]);
    act(() => result.current.updateSpace(s.id, { ...trip, name: "Goa 2026" }));
    await waitFor(() => expect(result.current.sync).toBe("saved"));
    expect(upserted().at(-1)).toMatchObject({ id: s.id, name: "Goa 2026" });

    act(() => result.current.removeSpace(server.id));
    expect(result.current.spaces.map((x) => x.id)).toEqual([s.id]);
    await waitFor(() => expect(repo.deleteMany).toHaveBeenCalledWith([server.id]));
  });

  it("keeps offline changes and pushes them after a successful load", async () => {
    vi.mocked(repo.fetchAll).mockRejectedValueOnce(new Error("Failed to fetch"));
    const { result, onError } = setup();
    await waitFor(() => expect(result.current.sync).toBe("error"));
    expect(onError).toHaveBeenCalledTimes(1);
    act(() => void result.current.addSpace(trip));
    expect(loadSpacesCache("u1").outbox).toHaveLength(1);
    act(() => result.current.retrySync());
    await waitFor(() => expect(result.current.sync).toBe("saved"));
    expect(result.current.spaces.map((x) => x.name)).toEqual(["Goa"]);
    expect(loadSpacesCache("u1").outbox).toEqual([]);
  });

  it("imports guest spaces with fresh ids and returns the id map", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.sync).toBe("saved"));
    const guest = buildSpace(trip);
    let map = new Map<string, string>();
    act(() => void (map = result.current.importSpaces([guest])));
    const newId = map.get(guest.id)!;
    expect(newId).toBeTruthy();
    expect(newId).not.toBe(guest.id);
    expect(result.current.spaces[0]).toMatchObject({ id: newId, name: "Goa", budget: 1000 });
  });
});
