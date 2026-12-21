/**
 * Campaign v3 — sober SVG charts for the PDF and the post images. Every value comes from a
 * published artifact passed in by the caller; these functions only draw.
 * One accent (BESS green); comparison series in grey; no gradients, no grids beyond a baseline.
 */
import { C, es } from "./style.mjs";

const MONO = `font-family="Inter, sans-serif" font-feature-settings="'tnum' 1"`;
const SANS = `font-family="Inter, sans-serif"`;

function scale(d0, d1, r0, r1) {
  return (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);
}

/** Price line + battery power bars for the launch day (96 quarters). */
export function dayChart(day, { w = 904, h = 560, fs = 18 } = {}) {
  const n = day.price_es_eur_per_mwh.length;
  const padL = 64;
  const padR = 16;
  const x = scale(0, n, padL, w - padR);
  const priceTop = fs + 22;
  const priceBot = h * 0.47;
  const pMin = -10;
  const pMax = 180;
  const yP = scale(pMin, pMax, priceBot, priceTop);
  const bessLabel = priceBot + fs + 30;
  const bessTop = bessLabel + 22;
  const bessBot = h - fs - 26;
  const bMax = 100;
  const yB = scale(-bMax, bMax, bessBot, bessTop);
  const bw = (w - padL - padR) / n;
  const pts = day.price_es_eur_per_mwh.map((p, i) => `${(x(i) + bw / 2).toFixed(1)},${yP(p).toFixed(1)}`).join(" ");
  const bars = day.p_bess_mw
    .map((p, i) => {
      const y0 = yB(0);
      const y1 = yB(p);
      return `<rect x="${(x(i) + 0.6).toFixed(1)}" y="${Math.min(y0, y1).toFixed(1)}" width="${(bw - 1.2).toFixed(1)}" height="${Math.abs(y1 - y0).toFixed(1)}" fill="${C.green}" opacity="${p > 0 ? 1 : 0.5}"/>`;
    })
    .join("");
  const ticks = [0, 6, 12, 18, 24]
    .map((hh) => `<text x="${x(hh * 4).toFixed(1)}" y="${h - 8}" ${MONO} font-size="${fs}" fill="${C.text3}" text-anchor="middle">${String(hh).padStart(2, "0")}</text>`)
    .join("");
  const pLabels = [0, 50, 100, 150]
    .map((v) => `<text x="${padL - 12}" y="${(yP(v) + fs * 0.35).toFixed(1)}" ${MONO} font-size="${fs}" fill="${C.text3}" text-anchor="end">${v}</text><line x1="${padL}" x2="${w - padR}" y1="${yP(v)}" y2="${yP(v)}" stroke="${C.border}"/>`)
    .join("");
  const mark = (i, label, dy, anchor) => {
    const cx = x(i) + bw / 2;
    const cy = yP(day.price_es_eur_per_mwh[i]);
    return `<circle cx="${cx}" cy="${cy}" r="5" fill="${C.text}"/><text x="${cx + (anchor === "end" ? -12 : 12)}" y="${cy + dy}" ${SANS} font-size="${fs + 2}" font-weight="560" fill="${C.text}" text-anchor="${anchor}">${label}</text>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<text x="0" y="${fs}" ${SANS} font-size="${fs}" fill="${C.text2}">Precio del mercado diario, €/MWh</text>
${pLabels}
<polyline points="${pts}" fill="none" stroke="${C.text}" stroke-width="2.4" stroke-linejoin="round"/>
${mark(56, "14:00 · \u22120,39", -16, "start")}
${mark(88, "22:00 · 167,20", -14, "end")}
<text x="0" y="${bessLabel}" ${SANS} font-size="${fs}" fill="${C.text2}">Batería, MW (arriba entrega, abajo guarda)</text>
<line x1="${padL}" x2="${w - padR}" y1="${yB(0)}" y2="${yB(0)}" stroke="${C.text3}"/>
<text x="${padL - 12}" y="${yB(96) + fs * 0.35}" ${MONO} font-size="${fs}" fill="${C.text3}" text-anchor="end">96</text>
<text x="${padL - 12}" y="${yB(-96) + fs * 0.35}" ${MONO} font-size="${fs}" fill="${C.text3}" text-anchor="end">\u221296</text>
${bars}
${ticks}
</svg>`;
}

/** Grouped monthly bars (M€): PV only in grey, hybrid in green. */
export function monthlyBars(months, { w = 904, h = 480, fs = 18 } = {}) {
  const padL = 56;
  const top = 20;
  const bot = h - 40;
  const max = Math.ceil(Math.max(...months.map((m) => m.hybrid)) / 1e6);
  const y = scale(0, max, bot, top);
  const slot = (w - padL) / months.length;
  const bw = slot * 0.32;
  const bars = months
    .map((m, i) => {
      const x0 = padL + i * slot + slot * 0.16;
      return `<rect x="${x0.toFixed(1)}" y="${y(m.pvOnly / 1e6).toFixed(1)}" width="${bw.toFixed(1)}" height="${(bot - y(m.pvOnly / 1e6)).toFixed(1)}" fill="${C.text3}"/>
<rect x="${(x0 + bw + 2).toFixed(1)}" y="${y(m.hybrid / 1e6).toFixed(1)}" width="${bw.toFixed(1)}" height="${(bot - y(m.hybrid / 1e6)).toFixed(1)}" fill="${C.green}"/>
<text x="${(x0 + bw + 1).toFixed(1)}" y="${h - 8}" ${SANS} font-size="${fs}" fill="${C.text3}" text-anchor="middle">${m.label}</text>`;
    })
    .join("");
  const grid = Array.from({ length: max + 1 }, (_, v) => v)
    .filter((v) => v % 1 === 0)
    .map((v) => `<text x="${padL - 12}" y="${y(v) + fs * 0.35}" ${MONO} font-size="${fs}" fill="${C.text3}" text-anchor="end">${v}</text><line x1="${padL}" x2="${w}" y1="${y(v)}" y2="${y(v)}" stroke="${v === 0 ? C.text3 : C.border}"/>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${grid}${bars}</svg>`;
}

/** Horizontal bars with a value label; `rows`: {label, value, text, accent}. */
export function hbars(rows, { w = 904, fs = 22, rowH = 92, max } = {}) {
  const m = max ?? Math.max(...rows.map((r) => r.value));
  const labelW = 0;
  const h = rows.length * rowH;
  const body = rows
    .map((r, i) => {
      const y0 = i * rowH;
      const bwid = ((w - labelW - 4) * r.value) / m;
      return `<text x="0" y="${y0 + fs}" ${SANS} font-size="${fs}" fill="${C.text2}">${r.label}</text>
<text x="${w}" y="${y0 + fs}" ${SANS} font-size="${fs + 2}" font-weight="600" fill="${C.text}" text-anchor="end">${r.text}</text>
<rect x="0" y="${y0 + fs + 16}" width="${bwid.toFixed(1)}" height="16" rx="2" fill="${r.accent ? C.green : C.text3}"/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
}

/** Battery state of health over 10 years. */
export function sohChart(deg, { w = 904, h = 300, fs = 18 } = {}) {
  const padL = 64;
  const x = scale(0, 10, padL, w - 24);
  const y = scale(85, 100, h - 40, 16);
  const pts = deg.map((d) => `${x(d.year).toFixed(1)},${y(d.soh_pct).toFixed(1)}`).join(" ");
  const last = deg[deg.length - 1];
  const yl = [85, 90, 95, 100]
    .map((v) => `<text x="${padL - 12}" y="${y(v) + fs * 0.35}" ${MONO} font-size="${fs}" fill="${C.text3}" text-anchor="end">${v}</text><line x1="${padL}" x2="${w - 24}" y1="${y(v)}" y2="${y(v)}" stroke="${C.border}"/>`)
    .join("");
  const xl = [0, 2, 4, 6, 8, 10]
    .map((v) => `<text x="${x(v)}" y="${h - 8}" ${MONO} font-size="${fs}" fill="${C.text3}" text-anchor="middle">${v}</text>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${yl}${xl}
<polyline points="${pts}" fill="none" stroke="${C.green}" stroke-width="2.6"/>
<circle cx="${x(last.year)}" cy="${y(last.soh_pct)}" r="5" fill="${C.text}"/>
<text x="${x(last.year) - 14}" y="${y(last.soh_pct) + 34}" ${SANS} font-size="${fs + 2}" font-weight="560" fill="${C.text}" text-anchor="end">año 10 · ${es(last.soh_pct, 2)} %</text></svg>`;
}

/** Frequency after the generation trip: grid-forming (solid) vs grid-following (dashed). */
export function freqChart(ev, { w = 904, h = 440, fs = 18 } = {}) {
  const padL = 84;
  const t = ev.t_s;
  const x = scale(0, 12, padL, w - 44);
  const y = scale(49.35, 50.02, h - 40, 16);
  const line = (arr) =>
    t
      .map((tt, i) => (tt <= 12 ? `${x(tt).toFixed(1)},${y(arr[i]).toFixed(1)}` : null))
      .filter(Boolean)
      .join(" ");
  const yl = [49.4, 49.6, 49.8, 50.0]
    .map((v) => `<text x="${padL - 12}" y="${y(v) + fs * 0.35}" ${MONO} font-size="${fs}" fill="${C.text3}" text-anchor="end">${es(v, 1)}</text><line x1="${padL}" x2="${w - 16}" y1="${y(v)}" y2="${y(v)}" stroke="${C.border}"/>`)
    .join("");
  const xl = [0, 3, 6, 9, 12]
    .map((v) => `<text x="${x(v)}" y="${h - 8}" ${MONO} font-size="${fs}" fill="${C.text3}" text-anchor="middle">${v} s</text>`)
    .join("");
  const nadir = (arr) => {
    let k = 0;
    arr.forEach((v, i) => {
      if (v < arr[k]) k = i;
    });
    return { tt: t[k], v: arr[k] };
  };
  const a = nadir(ev.f_gfm_hz);
  const b = nadir(ev.f_gfl_hz);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${yl}${xl}
<polyline points="${line(ev.f_gfl_hz)}" fill="none" stroke="${C.text2}" stroke-width="2.2" stroke-dasharray="7 6"/>
<polyline points="${line(ev.f_gfm_hz)}" fill="none" stroke="${C.green}" stroke-width="2.8"/>
<circle cx="${x(a.tt)}" cy="${y(a.v)}" r="5" fill="${C.text}"/>
<text x="${x(5.2)}" y="${y(49.5)}" ${SANS} font-size="${fs + 2}" font-weight="560" fill="${C.text}">forma la red · ${es(a.v, 2)} Hz</text>
<circle cx="${x(b.tt)}" cy="${y(b.v)}" r="5" fill="${C.text2}"/>
<text x="${x(5.2)}" y="${y(49.43)}" ${SANS} font-size="${fs + 2}" fill="${C.text2}">sigue la red · ${es(b.v, 2)} Hz</text></svg>`;
}
