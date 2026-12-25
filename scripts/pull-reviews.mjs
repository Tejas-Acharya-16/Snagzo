// Copies the reviews you approved in Supabase into src/data/reviews.json, so the next deploy shows them.
//
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run reviews:pull
//
// Set the two values in your own terminal for this one command. Never put them in a file in the repo.
// Approve a review by setting its status to "approved" in the Supabase table editor (table: reviews).
import { readFileSync, writeFileSync } from "node:fs";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your terminal for this command, then run it again.");
  process.exit(1);
}

const res = await fetch(
  `${url}/rest/v1/reviews?status=eq.approved&consented=is.true&select=id,name,piece,piece_id,rating,text,created_at&order=created_at.asc`,
  { headers: { apikey: key, Authorization: `Bearer ${key}` } },
);
if (!res.ok) {
  console.error(`Supabase said ${res.status}. Check the URL and key, and that migration 003_reviews.sql has been run.`);
  process.exit(1);
}
const rows = await res.json();

const file = new URL("../src/data/reviews.json", import.meta.url);
const current = JSON.parse(readFileSync(file, "utf8"));
const have = new Set(current.map((r) => r.id).filter(Boolean));
const added = rows
  .filter((r) => !have.has(r.id))
  .map((r) => ({
    id: r.id,
    name: r.name,
    piece: r.piece,
    pieceId: r.piece_id,
    text: r.text,
    date: String(r.created_at).slice(0, 10),
    rating: Number(r.rating),
    consented: true,
    verified: true,
  }));

writeFileSync(file, JSON.stringify([...current, ...added], null, 2) + "\n");
console.log(`Added ${added.length} approved review(s). Now run npm run check, then deploy.`);
