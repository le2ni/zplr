import opentype from "opentype.js";
import { describe, expect, it } from "vitest";
import { OpenTypeFontEngine } from "./fontEngine";

describe("OpenTypeFontEngine", () => {
  it.each(["clockwise", "counterclockwise"])(
    "fills overlapping %s strokes and keeps the inner contour hollow",
    async (direction) => {
      const path = new opentype.Path();
      function rectangle(x1: number, y1: number, x2: number, y2: number) {
        if (direction === "clockwise") [x1, x2] = [x2, x1];
        path.moveTo(x1, y1);
        path.lineTo(x2, y1);
        path.lineTo(x2, y2);
        path.lineTo(x1, y2);
        path.close();
      }

      // A hollow box with a crossbar overlapping both sides.
      rectangle(100, 0, 700, 700);
      rectangle(600, 100, 200, 600);
      rectangle(0, 300, 800, 400);
      const bytes = new opentype.Font({
        familyName: "Test",
        styleName: "Regular",
        unitsPerEm: 800,
        ascender: 700,
        descender: -100,
        glyphs: [
          new opentype.Glyph({
            name: ".notdef",
            advanceWidth: 800,
            path: new opentype.Path(),
          }),
          new opentype.Glyph({ name: "H", unicode: 72, advanceWidth: 800, path }),
        ],
      }).toArrayBuffer();
      const engine = new OpenTypeFontEngine({ resolveFont: async () => bytes });
      const raster = await engine.rasterize("E:TEST.OTF", "H", 8, 8);

      expect(raster?.data).toEqual(
        new Uint8Array([
          0b01111110,
          0b01000010,
          0b01000010,
          0b11111111,
          0b01000010,
          0b01000010,
          0b01111110,
          0b00000000,
        ])
      );
    }
  );

  it("does not retain glyph rasters beyond its cache pixel budget", async () => {
    const bounded = new OpenTypeFontEngine(undefined, 4);
    const uncachedFirst = bounded.rasterizeBuiltIn("A", 3, 2);
    const uncachedSecond = bounded.rasterizeBuiltIn("A", 3, 2);

    expect(uncachedSecond).not.toBe(uncachedFirst);
    await Promise.all([uncachedFirst, uncachedSecond]);

    const cached = new OpenTypeFontEngine(undefined, 6);
    const cachedFirst = cached.rasterizeBuiltIn("A", 3, 2);
    const cachedSecond = cached.rasterizeBuiltIn("A", 3, 2);

    expect(cachedSecond).toBe(cachedFirst);
    await cachedFirst;
  });
});
