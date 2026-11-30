import type { Category, TxType } from "./types";

export const EXPENSE_CATEGORIES: Category[] = [
  { id: "food", label: "Food & Dining", icon: "🍽️", color: "#f97316" },
  { id: "groceries", label: "Groceries", icon: "🛒", color: "#65a30d" },
  { id: "transport", label: "Transport", icon: "🚕", color: "#0ea5e9" },
  { id: "fuel", label: "Fuel", icon: "⛽", color: "#475569" },
  { id: "shopping", label: "Shopping", icon: "🛍️", color: "#ec4899" },
  { id: "bills", label: "Bills & Utilities", icon: "💡", color: "#ca8a04" },
  { id: "rent", label: "Rent & Housing", icon: "🏠", color: "#8b5cf6" },
  { id: "health", label: "Health", icon: "💊", color: "#ef4444" },
  { id: "entertainment", label: "Entertainment", icon: "🎬", color: "#d946ef" },
  { id: "education", label: "Education", icon: "📚", color: "#2563eb" },
  { id: "travel", label: "Travel", icon: "✈️", color: "#0891b2" },
  { id: "personal", label: "Personal Care", icon: "💇", color: "#f43f5e" },
  { id: "gifts", label: "Gifts & Donations", icon: "🎁", color: "#a855f7" },
  { id: "emi", label: "EMI & Loans", icon: "🏦", color: "#78716c" },
  { id: "investment", label: "Investments", icon: "📈", color: "#059669" },
  { id: "other", label: "Other", icon: "📦", color: "#94a3b8" },
];

export const INCOME_CATEGORIES: Category[] = [
  { id: "salary", label: "Salary", icon: "💼", color: "#16a34a" },
  { id: "freelance", label: "Freelance", icon: "🧑‍💻", color: "#0d9488" },
  { id: "business", label: "Business", icon: "🏪", color: "#0284c7" },
  { id: "interest", label: "Interest & Returns", icon: "💹", color: "#059669" },
  { id: "refund", label: "Refund & Cashback", icon: "↩️", color: "#7c3aed" },
  { id: "gift_in", label: "Gift Received", icon: "🎉", color: "#db2777" },
  { id: "other_income", label: "Other Income", icon: "💰", color: "#64748b" },
];

export const DEFAULT_CATEGORY: Record<TxType, string> = { expense: "other", income: "other_income" };

const ALL = [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES];
const BY_ID: Record<string, Category> = Object.fromEntries(ALL.map((c) => [c.id, c]));

export const categoriesFor = (type: TxType): Category[] =>
  type === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

export const getCategory = (id: string): Category => BY_ID[id] ?? BY_ID.other;

export const isValidCategory = (type: TxType, id: string): boolean =>
  categoriesFor(type).some((c) => c.id === id);

// Lower-case keywords for the instant, offline first guess.
// The AI result (if keys are configured) replaces this in the background.
export const CATEGORY_KEYWORDS: Record<string, string[]> = {
  food: ["swiggy", "zomato", "restaurant", "hotel food", "lunch", "dinner", "breakfast", "snack", "tea", "coffee", "cafe", "biryani", "pizza", "burger", "juice", "dosa", "meal", "food", "bakery", "canteen", "kfc", "mcdonald", "domino", "starbucks"],
  groceries: ["grocery", "groceries", "vegetable", "veggies", "fruits", "milk", "bigbasket", "blinkit", "zepto", "instamart", "dmart", "supermarket", "rice", "provision", "kirana", "eggs", "meat", "chicken", "fish"],
  transport: ["uber", "ola", "rapido", "auto", "cab", "taxi", "bus", "metro", "train", "parking", "toll", "fastag", "bike service", "car service"],
  fuel: ["petrol", "diesel", "fuel", "cng", "gas station", "bunk"],
  shopping: ["amazon", "flipkart", "myntra", "ajio", "meesho", "nykaa", "clothes", "dress", "shirt", "shoes", "shopping", "electronics", "mobile", "gadget", "watch"],
  bills: ["electricity", "eb bill", "current bill", "water bill", "gas bill", "cylinder", "recharge", "jio", "airtel", "vi ", "bsnl", "wifi", "broadband", "internet", "dth", "postpaid", "bill"],
  rent: ["rent", "maintenance", "house", "pg ", "hostel", "lease", "plumber", "electrician", "repair"],
  health: ["hospital", "doctor", "clinic", "medical", "medicine", "pharmacy", "apollo", "lab test", "dental", "insurance", "gym", "health"],
  entertainment: ["netflix", "prime", "hotstar", "spotify", "movie", "cinema", "pvr", "game", "concert", "youtube", "subscription", "party"],
  education: ["school", "college", "fees", "tuition", "course", "udemy", "book", "exam", "coaching", "stationery"],
  travel: ["flight", "airline", "indigo", "irctc", "hotel", "trip", "tour", "makemytrip", "goibibo", "oyo", "booking", "holiday", "vacation"],
  personal: ["salon", "haircut", "spa", "parlour", "parlor", "cosmetic", "grooming", "laundry"],
  gifts: ["gift", "donation", "charity", "temple", "church", "mosque", "wedding", "birthday"],
  emi: ["emi", "loan", "credit card", "interest paid"],
  investment: ["sip", "mutual fund", "stock", "shares", "zerodha", "groww", "fd ", "fixed deposit", "rd ", "gold", "ppf", "nps"],
  salary: ["salary", "payroll", "stipend", "wages", "bonus"],
  freelance: ["freelance", "client", "project payment", "upwork", "fiverr", "invoice"],
  business: ["business", "sales", "shop income", "profit"],
  interest: ["interest", "dividend", "returns", "maturity"],
  refund: ["refund", "cashback", "reversal", "reimbursement"],
  gift_in: ["gift", "received from"],
};

/** Instant offline guess from keywords. Always returns a valid id. */
export const guessCategory = (title: string, type: TxType): string => {
  const text = ` ${title.toLowerCase()} `;
  const match = categoriesFor(type).find((c) =>
    (CATEGORY_KEYWORDS[c.id] ?? []).some((kw) => text.includes(kw))
  );
  return match ? match.id : DEFAULT_CATEGORY[type];
};
