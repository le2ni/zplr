import * as opentypeModule from "opentype.js";
import type { Font, PathCommand } from "opentype.js";
import {
  TEX_GYRE_HEROS_TOP_OFFSET_RATIO,
  TEX_GYRE_HEROS_VERTICAL_SCALE,
  texGyreHerosCondensedOtf,
} from "@/assets/texGyreHerosCondensed.generated";
import type { FontProvider, MonochromeRaster } from "@/types/RenderJob";
import { createMonochromeRaster, setDot } from "./raster";

interface Point {
  x: number;
  y: number;
}

interface GlyphOutline {
  index?: number;
  advanceWidth?: number;
  path: { commands: readonly PathCommand[] };
}

interface VariableFont extends Font {
  variation?: {
    getTransform(
      glyph: GlyphOutline,
      coordinates: Readonly<Record<string, number>>
    ): GlyphOutline;
  };
}

function arrayBuffer(data: Uint8Array): ArrayBuffer {
  return data.buffer.slice(
    data.byteOffset,
    data.byteOffset + data.byteLength
  ) as ArrayBuffer;
}

function parseFont(data: Uint8Array | ArrayBuffer): Font {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  // opentype.js 2 exposes named exports from its bundler entry but only a
  // CommonJS default from Node's package entry. Supporting both shapes keeps
  // the canonical font engine identical in native Node and browser builds.
  const moduleWithDefault = opentypeModule as typeof opentypeModule & {
    default?: typeof opentypeModule;
  };
  const parser = opentypeModule.parse ?? moduleWithDefault.default?.parse;
  if (!parser) throw new Error("The OpenType parser is unavailable.");
  return parser(arrayBuffer(bytes));
}

export class OpenTypeFontEngine {
  private readonly fonts = new Map<string, Promise<Font | undefined>>();
  private readonly glyphs = new Map<
    string,
    Promise<MonochromeRaster | undefined>
  >();
  private cachedGlyphPixels = 0;
  private readonly builtIn = Promise.resolve().then(() => {
    try {
      return parseFont(texGyreHerosCondensedOtf());
    } catch {
      return undefined;
    }
  });

  constructor(
    private readonly provider?: FontProvider,
    private readonly maxCachedGlyphPixels = Number.MAX_SAFE_INTEGER
  ) {}

  private cachedGlyph(
    key: string,
    width: number,
    height: number,
    create: () => Promise<MonochromeRaster | undefined>
  ): Promise<MonochromeRaster | undefined> {
    const existing = this.glyphs.get(key);
    if (existing) return existing;

    const normalizedWidth = Math.max(1, Math.trunc(width));
    const normalizedHeight = Math.max(1, Math.trunc(height));
    const pixels = normalizedWidth * normalizedHeight;
    const canCache =
      Number.isSafeInteger(pixels) &&
      pixels <= this.maxCachedGlyphPixels - this.cachedGlyphPixels;
    const raster = create();
    if (!canCache) return raster;

    this.cachedGlyphPixels += pixels;
    let cached!: Promise<MonochromeRaster | undefined>;
    const release = () => {
      if (this.glyphs.get(key) !== cached) return;
      this.glyphs.delete(key);
      this.cachedGlyphPixels -= pixels;
    };
    cached = raster.then(
      (value) => {
        if (!value) release();
        return value;
      },
      (error) => {
        release();
        throw error;
      }
    );
    this.glyphs.set(key, cached);
    return cached;
  }

  private load(name: string): Promise<Font | undefined> {
    const key = name.trim().toUpperCase();
    const existing = this.fonts.get(key);
    if (existing) return existing;
    const loaded = (async () => {
      const data = await this.provider?.resolveFont(name);
      if (!data) return undefined;
      try {
        return parseFont(data);
      } catch {
        return undefined;
      }
    })();
    this.fonts.set(key, loaded);
    return loaded;
  }

  async hasFont(name: string): Promise<boolean> {
    return (await this.load(name)) !== undefined;
  }

  rasterizeBuiltIn(
    character: string,
    width: number,
    height: number,
    calibration?: Readonly<{
      verticalScale?: number;
      topOffsetRatio?: number;
    }>
  ): Promise<MonochromeRaster | undefined> {
    const key = [
      "0",
      character,
      width,
      height,
      calibration?.verticalScale ?? "default",
      calibration?.topOffsetRatio ?? "default",
    ].join(":");
    return this.cachedGlyph(key, width, height, () =>
      this.builtIn.then((font) =>
        font
          ? rasterizeOutline(
              font,
              character,
              width,
              height,
              {
                verticalScale:
                  calibration?.verticalScale ?? TEX_GYRE_HEROS_VERTICAL_SCALE,
                topOffsetRatio:
                  calibration?.topOffsetRatio ??
                  TEX_GYRE_HEROS_TOP_OFFSET_RATIO,
              }
            )
          : undefined
      )
    );
  }

  rasterize(
    name: string,
    character: string,
    width: number,
    height: number
  ): Promise<MonochromeRaster | undefined> {
    const key = `${name.trim().toUpperCase()}:${character}:${width}:${height}`;
    return this.cachedGlyph(key, width, height, () =>
      this.load(name).then((font) =>
        font ? rasterizeOutline(font, character, width, height) : undefined
      )
    );
  }
}

function rasterizeOutline(
  font: Font,
  character: string,
  width: number,
  height: number,
  calibration?: Readonly<{
    variation?: Readonly<Record<string, number>>;
    verticalScale?: number;
    topOffsetRatio?: number;
  }>
): MonochromeRaster | undefined {
  const variableFont = font as VariableFont;
  let glyph = (character === "\0" ? font.glyphs.get(0) : font.charToGlyph(character)) as unknown as GlyphOutline;
  if (glyph.index === 0 && character !== "\0") return undefined;
  if (calibration?.variation && variableFont.variation) {
    glyph = variableFont.variation.getTransform(
      glyph,
      calibration.variation
    );
  }

  const raster = createMonochromeRaster(
    Math.max(1, Math.trunc(width)),
    Math.max(1, Math.trunc(height))
  );
  if (glyph.path.commands.length === 0) return raster;

  const advance = Math.max(1, glyph.advanceWidth ?? font.unitsPerEm);
  // ZPL scalable-font height is an em cell whose top aligns with the cap
  // height. Scaling against ascender-to-descender would make resident Font 0
  // visibly too short and push its ink down inside the requested field box.
  const verticalUnits = Math.max(1, font.unitsPerEm);
  const capHeight = Math.max(
    1,
    font.tables.os2?.sCapHeight || Math.round(font.ascender * 0.7)
  );
  const scaleX = raster.width / advance;
  const scaleY =
    (raster.height * (calibration?.verticalScale ?? 1)) / verticalUnits;
  const topOffset = raster.height * (calibration?.topOffsetRatio ?? 0);
  const map = (point: Point): Point => ({
    x: point.x * scaleX,
    y: (capHeight - point.y) * scaleY + topOffset,
  });
  const contours = flatten(glyph.path.commands).map((contour) =>
    contour.map(map)
  );
  for (let y = 0; y < raster.height; y++) {
    const intersections: { x: number; direction: number }[] = [];
    const scanY = y + 0.5;
    for (const contour of contours) {
      for (let index = 0; index < contour.length; index++) {
        const start = contour[index];
        const end = contour[(index + 1) % contour.length];
        if ((start.y > scanY) === (end.y > scanY)) continue;
        const dy = end.y - start.y;
        intersections.push({
          x: start.x + ((scanY - start.y) * (end.x - start.x)) / dy,
          direction: dy > 0 ? 1 : -1,
        });
      }
    }
    // With nonzero winding, overlapping strokes add up and opposite edges cancel.
    intersections.sort((left, right) => left.x - right.x);
    let winding = 0;
    let spanStart = 0;
    for (const { x, direction } of intersections) {
      if (winding === 0) spanStart = x;
      winding += direction;
      if (winding !== 0 || x === spanStart) continue;
      const start = Math.max(0, Math.ceil(spanStart - 0.5));
      const end = Math.min(raster.width - 1, Math.floor(x - 0.5));
      for (let column = start; column <= end; column++) setDot(raster, column, y);
    }
  }
  return raster;
}

function flatten(commands: readonly PathCommand[]): Point[][] {
  const contours: Point[][] = [];
  let contour: Point[] = [];
  let current: Point = { x: 0, y: 0 };
  const finish = () => {
    if (contour.length > 1) contours.push(contour);
    contour = [];
  };
  for (const command of commands) {
    if (command.type === "M") {
      finish();
      current = { x: command.x, y: command.y };
      contour.push(current);
    } else if (command.type === "L") {
      current = { x: command.x, y: command.y };
      contour.push(current);
    } else if (command.type === "Q") {
      const start = current;
      for (let step = 1; step <= 12; step++) {
        const t = step / 12;
        const inverse = 1 - t;
        contour.push({
          x:
            inverse * inverse * start.x +
            2 * inverse * t * command.x1 +
            t * t * command.x,
          y:
            inverse * inverse * start.y +
            2 * inverse * t * command.y1 +
            t * t * command.y,
        });
      }
      current = { x: command.x, y: command.y };
    } else if (command.type === "C") {
      const start = current;
      for (let step = 1; step <= 16; step++) {
        const t = step / 16;
        const inverse = 1 - t;
        contour.push({
          x:
            inverse ** 3 * start.x +
            3 * inverse * inverse * t * command.x1 +
            3 * inverse * t * t * command.x2 +
            t ** 3 * command.x,
          y:
            inverse ** 3 * start.y +
            3 * inverse * inverse * t * command.y1 +
            3 * inverse * t * t * command.y2 +
            t ** 3 * command.y,
        });
      }
      current = { x: command.x, y: command.y };
    } else if (command.type === "Z") {
      finish();
    }
  }
  finish();
  return contours;
}
