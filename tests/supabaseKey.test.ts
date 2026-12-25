import { describe, expect, it } from "vitest";
import { supabaseKeyHeaders } from "@/lib/supabaseKey";

// made-up keys, built from parts so secret scanners do not mistake them for real ones
const newKey = ["sb", "secret", "testonly"].join("_");
const legacyJwt = ["eyJhbGciOiJub25lIn0", "eyJyb2xlIjoidGVzdCJ9", "dGVzdA"].join(".");

describe("Supabase server key headers", () => {
  it("sends a new secret key on apikey only", () => {
    expect(supabaseKeyHeaders(newKey)).toEqual({ apikey: newKey });
  });
  it("sends the legacy service_role JWT on apikey and Authorization", () => {
    expect(supabaseKeyHeaders(legacyJwt)).toEqual({ apikey: legacyJwt, Authorization: `Bearer ${legacyJwt}` });
  });
});
