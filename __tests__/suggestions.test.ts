import { describe, expect, it } from "vitest";
import { buildTitleSuggestions, matchSuggestions } from "@/lib/suggestions";
import type { Transaction } from "@/lib/types";

let n = 0;
const tx = (o: Partial<Transaction>): Transaction => ({
  id: `t${n++}`, title: "x", amount: 100, type: "expense", date: "2026-11-01", category: "other",
  categorySource: "ai", categoryStatus: "done", createdAt: 0, updatedAt: 0, spaceId: null, ...o,
});

const LIST = [
  tx({ title: "swiggy dinner", category: "food", createdAt: 1 }),
  tx({ title: "Swiggy  Dinner ", category: "food", createdAt: 5 }),
  tx({ title: "Swiggy dinner", category: "food", createdAt: 3 }),
  tx({ title: "Petrol", category: "transport", createdAt: 2 }),
  tx({ title: "petrol", category: "fuel", createdAt: 4 }),
  tx({ title: "Rent", category: "rent", createdAt: 6 }), // used once → no suggestion
  tx({ title: "Salary", type: "income", category: "salary", createdAt: 7 }),
  tx({ title: "Salary", type: "income", category: "salary", createdAt: 8 }),
];

describe("buildTitleSuggestions", () => {
  it("keeps titles used at least twice, most used first", () => {
    const s = buildTitleSuggestions(LIST);
    expect(s.map((x) => [x.title, x.type, x.count])).toEqual([
      ["Swiggy Dinner", "expense", 3],
      ["Salary", "income", 2],
      ["petrol", "expense", 2],
    ]);
  });

  it("uses the spelling and category from the latest entry", () => {
    const petrol = buildTitleSuggestions(LIST).find((x) => x.title === "petrol");
    expect(petrol?.category).toBe("fuel");
  });

  it("skips categories still waiting for AI", () => {
    const s = buildTitleSuggestions([
      tx({ title: "Tea", category: "food", createdAt: 1 }),
      tx({ title: "Tea", category: "other", categoryStatus: "pending", createdAt: 2 }),
    ]);
    expect(s[0]).toMatchObject({ title: "Tea", count: 2, category: "food" });
  });
});

describe("matchSuggestions", () => {
  const all = buildTitleSuggestions(LIST);

  it("matches by type, start of title first, then start of any word", () => {
    const list = buildTitleSuggestions([
      ...LIST,
      tx({ title: "Dinner out", createdAt: 9 }),
      tx({ title: "Dinner out", createdAt: 10 }),
    ]);
    expect(matchSuggestions(list, "din", "expense").map((s) => s.title)).toEqual(["Dinner out", "Swiggy Dinner"]);
    expect(matchSuggestions(list, "din", "income")).toEqual([]);
  });

  it("ignores case and extra spaces, and hides what is already typed", () => {
    expect(matchSuggestions(all, "  SWIG ", "expense").map((s) => s.title)).toEqual(["Swiggy Dinner"]);
    expect(matchSuggestions(all, "swiggy dinner", "expense")).toEqual([]);
  });

  it("shows the most used titles when nothing is typed yet", () => {
    expect(matchSuggestions(all, "", "expense").map((s) => s.title)).toEqual(["Swiggy Dinner", "petrol"]);
  });

  it("limits the number of results", () => {
    expect(matchSuggestions(all, "", "expense", 1)).toHaveLength(1);
  });
});
