import { describe, expect, it } from "vitest";
import { flawLabel, flawRest } from "@/components/FlawMarks";

describe("flawRest: the line under the bold flaw label", () => {
  it("drops a first sentence the label already says, and the Not seen when worn line", () => {
    const note = "Inside: a small mended spot with a few loose threads on an inner seam, about 2 cm. Not seen when worn.";
    expect(flawLabel(note)).toBe("Inside: a small mended spot with a few loose threads on an inner seam, 2 cm");
    expect(flawRest(note)).toBe("");
  });

  it("keeps the extra sentences after it", () => {
    expect(flawRest("Inside: a short re-stitched line on the same seam, about 3 cm. Holds firm. Not seen when worn.")).toBe("Holds firm.");
  });

  it("keeps the whole note when the first sentence says more than the label", () => {
    const note = "Small hole about 2 cm on the left knee.";
    expect(flawLabel(note)).toBe("Small hole, 2 cm");
    expect(flawRest(note)).toBe(note);
  });
});
