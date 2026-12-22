import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
export function articleProof(user: string, article: string, gap: string) {
  return createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!)
    .update(JSON.stringify(["article-unlock", user, article, gap]))
    .digest("hex");
}
export function verifyProof(
  proof: string,
  user: string,
  article: string,
  gap: string,
) {
  return (
    /^[a-f0-9]{64}$/.test(proof) &&
    timingSafeEqual(
      Buffer.from(proof),
      Buffer.from(articleProof(user, article, gap)),
    )
  );
}
