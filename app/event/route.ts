import { cookies } from "next/headers";
import { z } from "zod";
import { base, database, sample } from "../../lib/db";
export async function POST(req: Request) {
  if (
    sample ||
    req.headers.get("origin") !== base ||
    Number(req.headers.get("content-length") || 0) > 1000
  )
    return new Response(null, { status: 403 });
  const parsed = z
    .object({
      event: z.enum(["Comparison", "Breakdown", "Gap", "Perspective", "home"]),
      subject: z.string().max(100),
      category: z.string().max(100).optional(),
    })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const jar = await cookies(),
    visitor =
      z.uuid().safeParse(jar.get("wid")?.value).data || crypto.randomUUID();
  jar.set("wid", visitor, {
    sameSite: "lax",
    httpOnly: true,
    secure: base.startsWith("https"),
    path: "/",
  });
  const db = database();
  if ((await db.rpc("throttle", { k: visitor, maximum: 90 })).data)
    await db.from("analytics_events").insert({ ...parsed.data, visitor });
  return new Response(null, { status: 204 });
}
