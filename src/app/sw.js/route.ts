import { serviceWorkerScript } from "@/lib/pwa/serviceWorker";

// Built once per deploy: the version changes with every build, so browsers pick up the new worker.
export const dynamic = "force-static";

export function GET() {
  return new Response(serviceWorkerScript(process.env.SNAGZO_BUILD ?? "dev"), {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      // always ask the server, so a new deploy reaches installed apps on their next visit
      "Cache-Control": "no-cache",
    },
  });
}
