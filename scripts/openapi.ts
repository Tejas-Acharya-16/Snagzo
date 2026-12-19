// Writes docs/api/openapi.json. Run with `npm run openapi` after changing a route's request schema.
import { writeFileSync } from "node:fs";
import { buildOpenApi } from "../src/lib/openapi";
writeFileSync("docs/api/openapi.json", JSON.stringify(buildOpenApi(), null, 2) + "\n");
console.log("docs/api/openapi.json written");
