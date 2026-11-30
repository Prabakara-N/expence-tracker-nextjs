import { expect, it } from "vitest";
import { acknowledge, applyOutbox, enqueue, nextSeq } from "@/lib/outbox";
import type { OutboxOp, Transaction } from "@/lib/types";

const tx = (id: string, title = id) => ({ id, title }) as Transaction;

it("keeps only the latest op per id (undo replaces delete)", () => {
  let box: OutboxOp[] = [];
  box = enqueue(box, { kind: "upsert", tx: tx("a", "v1") }, 1);
  box = enqueue(box, { kind: "upsert", tx: tx("b") }, 2);
  box = enqueue(box, { kind: "upsert", tx: tx("a", "v2") }, 3);
  expect(box.map((o) => o.seq)).toEqual([2, 3]);
  box = enqueue(box, { kind: "delete", id: "a" }, 4);
  box = enqueue(box, { kind: "upsert", tx: tx("a", "back") }, 5);
  expect(box.map((o) => o.kind)).toEqual(["upsert", "upsert"]);
  expect(nextSeq(box)).toBe(6);
});

it("acknowledge keeps ops replaced while in flight; applyOutbox overlays", () => {
  const sent: OutboxOp[] = [{ seq: 1, kind: "upsert", tx: tx("a", "v1") }];
  expect(acknowledge(enqueue(sent, { kind: "upsert", tx: tx("a", "v2") }, 2), sent).map((o) => o.seq)).toEqual([2]);
  expect(
    applyOutbox([tx("a", "server"), tx("b")], [
      { seq: 1, kind: "upsert", tx: tx("a", "local") },
      { seq: 2, kind: "delete", id: "b" },
      { seq: 3, kind: "upsert", tx: tx("c") },
    ])
  ).toEqual([tx("a", "local"), tx("c")]);
});
