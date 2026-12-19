import * as fontkit from "fontkit";

// The OG renderer joins Arabic letters but lays words out left to right and measures them unjoined,
// so Arabic lines come out reversed with ragged gaps. Arabic is drawn here instead: fontkit shapes
// each word, and the words are set right to left as SVG paths. Latin runs inside stay left to right.

type Font = fontkit.Font;
const AR = /[\u0600-\u06FF]/;

type Chunk = { glyphs: fontkit.Glyph[]; positions: fontkit.GlyphPosition[]; width: number };

function chunks(font: Font, text: string): Chunk[] {
  // Neighbouring Latin words stay together, in their own order (e.g. "My Pocket").
  const words: string[] = [];
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const last = words.at(-1);
    if (last !== undefined && !AR.test(w) && !AR.test(last)) words[words.length - 1] = `${last} ${w}`;
    else words.push(w);
  }
  return words.map((w) => {
    const arabic = AR.test(w);
    const run = font.layout(w, undefined, arabic ? "arab" : "latn", undefined, arabic ? "rtl" : "ltr");
    return { glyphs: run.glyphs, positions: run.positions, width: run.advanceWidth };
  });
}

/** A right-to-left paragraph as an SVG data URI, wrapped to `maxWidth` px and aligned to the right. */
export function arabicSvg(
  font: Font,
  text: string,
  { size, color, maxWidth, lineHeight = 1.35 }: { size: number; color: string; maxWidth: number; lineHeight?: number },
) {
  const scale = size / font.unitsPerEm;
  const space = font.layout(" ").advanceWidth * scale;
  const lines: Chunk[][] = [[]];
  let used = 0;
  for (const c of chunks(font, text)) {
    const w = c.width * scale;
    const line = lines.at(-1)!;
    if (line.length > 0 && used + space + w > maxWidth) {
      lines.push([c]);
      used = w;
    } else {
      line.push(c);
      used += (line.length > 1 ? space : 0) + w;
    }
  }

  const lineWidth = (l: Chunk[]) => l.reduce((s, c) => s + c.width * scale, 0) + space * (l.length - 1);
  const width = Math.ceil(Math.max(...lines.map(lineWidth)));
  const step = size * lineHeight;
  const height = Math.ceil(step * lines.length);
  const ascent = (font.ascent / (font.ascent - font.descent)) * size;

  let paths = "";
  lines.forEach((line, i) => {
    const baseline = i * step + (step - size) / 2 + ascent;
    let x = width; // first word at the right edge
    for (const c of line) {
      x -= c.width * scale;
      let pen = x;
      c.glyphs.forEach((g, j) => {
        const p = c.positions[j];
        const d = g.path.toSVG();
        if (d) {
          const gx = pen + p.xOffset * scale;
          const gy = baseline - p.yOffset * scale;
          paths += `<path transform="translate(${gx.toFixed(2)} ${gy.toFixed(2)}) scale(${scale.toFixed(5)} ${(-scale).toFixed(5)})" d="${d}"/>`;
        }
        pen += p.xAdvance * scale;
      });
      x -= space;
    }
  });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><g fill="${color}">${paths}</g></svg>`;
  return { src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, width, height };
}
