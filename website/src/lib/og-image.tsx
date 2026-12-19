import { readFile } from "node:fs/promises";
import { join } from "node:path";
import * as fontkit from "fontkit";
import { ImageResponse } from "next/og";
import type { Locale } from "@/i18n/routing";
import { arabicSvg } from "./og-text";

export const ogSize = { width: 1200, height: 630 };

const dir = join(process.cwd(), "src/og");
const fontFiles = Promise.all([
  readFile(join(dir, "ReadexPro_400Regular.ttf")),
  readFile(join(dir, "ReadexPro_700Bold.ttf")),
  readFile(join(dir, "icon-256.png"), "base64"),
]);

const C = {
  bg: "#151311",
  card: "#201D1A",
  text: "#F3ECE2",
  muted: "#9A8F82",
  line: "#34302B",
};
// Share of each account in the sample split, in order.
const split = [
  ["#7B9BD1", 15],
  ["#E8825A", 30],
  ["#C795BF", 20],
  ["#5DB5AE", 10],
  ["#7CBE8E", 15],
  ["#EBB84A", 10],
] as const;

function donut(size: number) {
  const stroke = 34;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gap = 6;
  let start = 0;
  const arcs = split
    .map(([color, pct]) => {
      const len = (pct / 100) * c - gap;
      const arc = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-dasharray="${len} ${c}" stroke-dashoffset="${-start}" transform="rotate(-90 ${size / 2} ${size / 2})"/>`;
      start += (pct / 100) * c;
      return arc;
    })
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${arcs}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** The shared look of every OG and Twitter image: name, headline, line, and the six-account donut. */
export async function renderOg({ locale, name, title, subtitle }: { locale: Locale; name: string; title: string; subtitle: string }) {
  const [regular, bold, icon] = await fontFiles;
  const rtl = locale === "ar";
  const textWidth = 640;

  const heading = rtl ? (
    (() => {
      const t = arabicSvg(fontkit.create(bold) as fontkit.Font, title, { size: 76, color: C.text, maxWidth: textWidth, lineHeight: 1.45 });
      // eslint-disable-next-line @next/next/no-img-element
      return <img src={t.src} width={t.width} height={t.height} alt="" />;
    })()
  ) : (
    <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.08, letterSpacing: -2, color: C.text, maxWidth: textWidth }}>{title}</div>
  );
  const sub = rtl ? (
    (() => {
      const t = arabicSvg(fontkit.create(regular) as fontkit.Font, subtitle, { size: 30, color: C.muted, maxWidth: textWidth, lineHeight: 1.6 });
      // eslint-disable-next-line @next/next/no-img-element
      return <img src={t.src} width={t.width} height={t.height} alt="" />;
    })()
  ) : (
    <div style={{ fontSize: 30, lineHeight: 1.45, color: C.muted, maxWidth: textWidth }}>{subtitle}</div>
  );

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: C.bg,
          backgroundImage: `radial-gradient(circle at ${rtl ? "18%" : "82%"} 42%, #2A2622 0%, ${C.bg} 55%)`,
          fontFamily: "Readex Pro",
          color: C.text,
          padding: "64px 72px 0",
        }}
      >
        <div style={{ display: "flex", flex: 1, flexDirection: rtl ? "row-reverse" : "row", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: rtl ? "flex-end" : "flex-start", gap: 28 }}>
            <div style={{ display: "flex", flexDirection: rtl ? "row-reverse" : "row", alignItems: "center", gap: 18 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`data:image/png;base64,${icon}`} width={64} height={64} style={{ borderRadius: 16 }} alt="" />
              {rtl ? (
                (() => {
                  const n = arabicSvg(fontkit.create(bold) as fontkit.Font, name, { size: 36, color: C.text, maxWidth: 400, lineHeight: 1.5 });
                  // eslint-disable-next-line @next/next/no-img-element
                  return <img src={n.src} width={n.width} height={n.height} alt="" />;
                })()
              ) : (
                <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: -0.5 }}>{name}</div>
              )}
            </div>
            {heading}
            {sub}
          </div>
          <div style={{ display: "flex", position: "relative", width: 360, height: 360, alignItems: "center", justifyContent: "center" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={donut(360)} width={360} height={360} style={{ position: "absolute", top: 0, left: 0 }} alt="" />
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{ fontSize: 52, fontWeight: 700, letterSpacing: -1.5 }}>20,000</div>
              {rtl ? (
                (() => {
                  const c = arabicSvg(fontkit.create(regular) as fontkit.Font, "ج.م", { size: 24, color: C.muted, maxWidth: 200, lineHeight: 1.4 });
                  // eslint-disable-next-line @next/next/no-img-element
                  return <img src={c.src} width={c.width} height={c.height} alt="" />;
                })()
              ) : (
                <div style={{ fontSize: 24, color: C.muted }}>EGP</div>
              )}
            </div>
          </div>
        </div>
        {/* The salary, split: the brand's six colours as one bar. */}
        <div style={{ display: "flex", gap: 8, height: 14, margin: "0 0 56px" }}>
          {split.map(([color, pct]) => (
            <div key={color} style={{ display: "flex", flexGrow: pct, background: color, borderRadius: 4 }} />
          ))}
        </div>
      </div>
    ),
    {
      ...ogSize,
      fonts: [
        { name: "Readex Pro", data: regular, weight: 400, style: "normal" },
        { name: "Readex Pro", data: bold, weight: 700, style: "normal" },
      ],
    },
  );
}
