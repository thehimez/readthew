import { processJob } from "./process-content-jobs/handler.ts";
if (
  Deno.env.get("SUPABASE_URL") !== "http://127.0.0.1:54321" ||
  !Deno.env.get("WORKER_SECRET")
)
  throw Error("Local worker configuration required");
while (true) {
  try {
    const response = await processJob(
      new Request("http://localhost/", {
        method: "POST",
        headers: { Authorization: "Bearer " + Deno.env.get("WORKER_SECRET") },
      }),
    );
    if (response.status !== 204)
      console.log(new Date().toISOString(), response.status);
  } catch {
    console.warn("Worker unavailable, retrying");
  }
  await new Promise((r) => setTimeout(r, 5000));
}
