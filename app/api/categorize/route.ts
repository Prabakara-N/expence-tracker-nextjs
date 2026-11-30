import { handleCategorize } from "@/lib/server/categorize";

export async function POST(request: Request) {
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const result = await handleCategorize(token, body);
  return Response.json(result.body, { status: result.status });
}
