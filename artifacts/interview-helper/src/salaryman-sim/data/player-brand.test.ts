import { describe, expect, it } from "vitest";
import { generateLogo, okImage, parseLogo } from "./player-brand";
describe("your business's logo", () => {
  it("is generated from the name, steady per seed, the first letter by default", () => {
    const a = generateLogo("PICASSO AI");
    expect(a).toEqual(generateLogo("PICASSO AI"));
    expect(a.glyph).toBe("P");
    expect(generateLogo("PICASSO AI", 3)).not.toEqual(a);
  });
  it("only keeps small image uploads and well-formed drawn logos", () => {
    expect(okImage("data:image/png;base64,AAAA")).toBe(true);
    expect(okImage("data:text/html;base64,AAAA")).toBe(false);
    expect(okImage("data:image/png;base64," + "A".repeat(30000))).toBe(false);
    expect(parseLogo({ shape: "hex", fg: "#fff", bg: "#000", glyph: "P" })).toBeTruthy();
    expect(parseLogo({ shape: "blob" })).toBeUndefined();
  });
});
