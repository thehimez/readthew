import { createHmac } from "node:crypto";
export function articleProof(user: string, article: string, gap: string) {
  return createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY!).update(JSON.stringify(["article-unlock", user, article, gap])).digest("hex");
}
