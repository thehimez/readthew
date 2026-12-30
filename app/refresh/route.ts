import { revalidateTag } from "next/cache";
import { validRefresh } from "../../lib/refresh";
// scripts/post.ts calls this after publishing so the change shows at once.
export async function POST(req: Request) {
  const { at, proof } = await req.json().catch(() => ({}));
  if (!validRefresh(at, proof)) return new Response(null, { status: 403 });
  revalidateTag("public-editorial", { expire: 0 });
  return new Response(null, { status: 204 });
}
