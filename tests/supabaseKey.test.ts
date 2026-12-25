import { describe, expect, it } from "vitest";
import { supabaseKeyHeaders } from "@/lib/supabaseKey";

describe("Supabase server key headers", () => {
  it("sends a new secret key on apikey only", () => {
    expect(supabaseKeyHeaders("sb_secret_abc123XYZ")).toEqual({ apikey: "sb_secret_abc123XYZ" });
  });
  it("sends the legacy service_role JWT on apikey and Authorization", () => {
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.c2lnbmF0dXJl";
    expect(supabaseKeyHeaders(jwt)).toEqual({ apikey: jwt, Authorization: `Bearer ${jwt}` });
  });
});
