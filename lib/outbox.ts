import type { NewOutboxOp, OutboxOp, Transaction } from "./types";

/** Pending changes not yet saved to the server. Only the latest op per id is kept. */
const opId = (op: NewOutboxOp) => (op.kind === "upsert" ? op.tx.id : op.id);

export const enqueue = (outbox: OutboxOp[], op: NewOutboxOp, seq: number): OutboxOp[] => [
  ...outbox.filter((o) => opId(o) !== opId(op)),
  { ...op, seq } as OutboxOp,
];

/** Removes ops that were sent, unless they were replaced meanwhile. */
export const acknowledge = <Op extends { seq: number }>(outbox: Op[], sent: Op[]): Op[] => {
  const sentSeqs = new Set(sent.map((o) => o.seq));
  return outbox.filter((o) => !sentSeqs.has(o.seq));
};

/** Server rows + pending local changes = what the user should see. */
export const applyOutbox = (rows: Transaction[], outbox: OutboxOp[]): Transaction[] => {
  const byId = new Map(rows.map((r) => [r.id, r]));
  outbox.forEach((op) => {
    if (op.kind === "upsert") byId.set(op.tx.id, op.tx);
    else byId.delete(op.id);
  });
  return [...byId.values()];
};

export const nextSeq = (outbox: { seq: number }[]) => outbox.reduce((m, o) => Math.max(m, o.seq), 0) + 1;
