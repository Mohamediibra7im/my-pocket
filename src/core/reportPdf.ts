// The monthly report as a printable A4 page (HTML that expo-print turns into a PDF).
// Light paper colours so it prints well; the same account colours as the app.
import type { Report } from './report';

/** Place names come from bank messages, so they're escaped before going into the page. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const egp = (piasters: number) =>
  (piasters / 100).toLocaleString('en-US', {
    minimumFractionDigits: piasters % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });

/** The app logo: a pocket with a ring of account colours (same drawing as in the app). */
function logo(colors: string[]): string {
  const shares = [0.46, 0.15, 0.15, 0.15, 0.09];
  const r = 26;
  const c = 2 * Math.PI * r;
  let at = 0;
  const ring = shares
    .map((share, i) => {
      const seg = `<circle cx="60" cy="44" r="${r}" fill="none" stroke="${colors[i % colors.length]}" stroke-width="10"
        stroke-dasharray="${share * c - 2.5} ${c}" stroke-dashoffset="${-at * c}" transform="rotate(-90 60 44)"/>`;
      at += share;
      return seg;
    })
    .join('');
  return `<svg width="44" height="44" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">${ring}
    <path d="M22 50 H98 V78 C98 98 80 108 60 112 C40 108 22 98 22 78 Z" fill="#2A2420" stroke="#2A2420" stroke-width="3"/>
    <path d="M30 57 H90 V77 C90 93 76 101 60 104 C44 101 30 93 30 77 Z" fill="none" stroke="#F5EDE1" stroke-opacity="0.55" stroke-width="1.5" stroke-dasharray="4 4"/>
  </svg>`;
}

export type PdfInput = {
  period: string;
  generatedOn: string;
  report: Report;
  changePercent: number | null;
  names: Record<string, string>;
  colors: Record<string, string>;
};

export function reportHtml({ period, generatedOn, report, changePercent, names, colors }: PdfInput): string {
  const kept = report.income - report.spent;
  const maxAccount = Math.max(1, ...report.byAccount.map((a) => a.spent));
  const changeText =
    changePercent === null
      ? 'First month'
      : changePercent === 0
        ? 'Same as last month'
        : `${Math.abs(changePercent)}% ${changePercent > 0 ? 'more' : 'less'} than last month`;
  const changeClass = changePercent === null || changePercent === 0 ? '' : changePercent > 0 ? 'warn' : 'good';

  const accountRows = report.byAccount.length
    ? report.byAccount
        .map(
          (a) => `<tr>
            <td class="name"><span class="dot" style="background:${colors[a.key]}"></span>${escapeHtml(names[a.key] ?? a.key)}</td>
            <td class="bar"><div class="track"><div class="fill" style="width:${(a.spent / maxAccount) * 100}%;background:${colors[a.key]}"></div></div></td>
            <td class="num muted">${Math.round((a.spent / Math.max(1, report.spent)) * 100)}%</td>
            <td class="num">${egp(a.spent)}</td>
          </tr>`,
        )
        .join('')
    : `<tr><td class="empty" colspan="4">No spending this month.</td></tr>`;

  const placeRows = report.topPlaces
    .map(
      (p, i) => `<tr>
        <td class="rank">${i + 1}</td>
        <td class="name">${escapeHtml(p.name)}</td>
        <td class="num muted">${p.count} ${p.count === 1 ? 'payment' : 'payments'}</td>
        <td class="num">${egp(p.spent)}</td>
      </tr>`,
    )
    .join('');

  return `<!doctype html>
<html><head><meta charset="utf-8"/>
<link href="https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;700&display=swap" rel="stylesheet"/>
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Lexend', -apple-system, Roboto, 'Segoe UI', sans-serif; color: #2A2420; background: #F5EDE1;
         -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { width: 210mm; min-height: 297mm; padding: 18mm 18mm 16mm; display: flex; flex-direction: column; }
  header { display: flex; align-items: center; justify-content: space-between; padding-bottom: 8mm; border-bottom: 1px solid #E2D6C4; }
  .brand { display: flex; align-items: center; gap: 12px; }
  .brand h1 { font-size: 20px; font-weight: 700; letter-spacing: -0.2px; }
  .brand p { font-size: 11px; color: #8A7F72; margin-top: 2px; }
  .period { text-align: right; }
  .period .label { font-size: 10px; color: #8A7F72; text-transform: uppercase; letter-spacing: 1.2px; }
  .period .value { font-size: 15px; font-weight: 700; margin-top: 3px; }
  h2 { font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 1.2px; color: #8A7F72; margin: 9mm 0 4mm; }
  .tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; margin-top: 8mm; }
  .tile { background: #FBF6EE; border: 1px solid #E6DBCB; border-radius: 14px; padding: 5mm; }
  .tile .label { font-size: 10px; color: #8A7F72; text-transform: uppercase; letter-spacing: 1px; }
  .tile .value { font-size: 22px; font-weight: 700; margin-top: 2mm; }
  .tile .value small { font-size: 11px; font-weight: 500; color: #8A7F72; margin-left: 3px; }
  .tile .note { font-size: 10px; margin-top: 2mm; color: #8A7F72; }
  .good { color: #3F8A57 !important; }
  .warn { color: #B07A12 !important; }
  .bad { color: #C2452D !important; }
  .card { background: #FBF6EE; border: 1px solid #E6DBCB; border-radius: 14px; padding: 2mm 5mm; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 3.2mm 0; font-size: 12px; vertical-align: middle; border-bottom: 1px solid #EFE5D6; }
  tr:last-child td { border-bottom: none; }
  td.name { font-weight: 500; white-space: nowrap; padding-right: 4mm; }
  td.num { text-align: right; font-weight: 700; white-space: nowrap; padding-left: 4mm; font-variant-numeric: tabular-nums; }
  td.num.muted { font-weight: 500; color: #8A7F72; width: 22mm; }
  td.bar { width: 55%; }
  td.rank { width: 8mm; color: #8A7F72; font-weight: 700; }
  td.empty { color: #8A7F72; text-align: center; }
  .dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 8px; vertical-align: 0; }
  .track { height: 7px; background: #EAE0D0; border-radius: 4px; overflow: hidden; }
  .fill { height: 100%; border-radius: 4px; }
  footer { margin-top: auto; padding-top: 6mm; border-top: 1px solid #E2D6C4; display: flex; justify-content: space-between;
           font-size: 9.5px; color: #8A7F72; }
</style></head>
<body><div class="page">
  <header>
    <div class="brand">${logo(Object.values(colors))}<div><h1>My Pocket</h1><p>Monthly report</p></div></div>
    <div class="period"><div class="label">Period</div><div class="value">${escapeHtml(period)}</div></div>
  </header>

  <div class="tiles">
    <div class="tile"><div class="label">Spent</div><div class="value">${egp(report.spent)}<small>EGP</small></div>
      <div class="note ${changeClass}">${changeText}</div></div>
    <div class="tile"><div class="label">Came in</div><div class="value good">${egp(report.income)}<small>EGP</small></div>
      <div class="note">Salary and extra money</div></div>
    <div class="tile"><div class="label">Left after spending</div>
      <div class="value ${kept < 0 ? 'bad' : ''}">${kept < 0 ? '−' : ''}${egp(Math.abs(kept))}<small>EGP</small></div>
      <div class="note">Came in minus spent</div></div>
  </div>

  <h2>By account</h2>
  <div class="card"><table>${accountRows}</table></div>

  ${placeRows ? `<h2>Biggest spending</h2><div class="card"><table>${placeRows}</table></div>` : ''}

  <footer><span>My Pocket · your money, on your phone</span><span>Made on ${escapeHtml(generatedOn)}</span></footer>
</div></body></html>`;
}
