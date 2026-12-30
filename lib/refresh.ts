import { createHmac, timingSafeEqual } from "node:crypto";
export const refreshProof = (at: number, key = process.env.SUPABASE_SERVICE_ROLE_KEY) => {
  if (!key) throw Error("Supabase is not configured");
  return createHmac("sha256", key).update("refresh:" + at).digest("hex");
};
export function validRefresh(at: unknown, proof: unknown) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || typeof at !== "number" || typeof proof !== "string") return false;
  if (!(Math.abs(Date.now() - at) < 300000)) return false;
  const a = Buffer.from(proof), b = Buffer.from(refreshProof(at));
  return a.length === b.length && timingSafeEqual(a, b);
}
