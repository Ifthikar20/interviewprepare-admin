// Two chart forms, drawn by hand (no library): a line chart for per-day counts, with a crosshair
// tooltip and a table twin, and ranked bars as a real table. Colours come from styles.css
// (series slots 1 to 3, light and dark), never from the data.

import { h, s, uid } from "./dom.js";
import * as f from "./format.js";
import { table } from "./ui.js";

const MAX_SERIES = 3;

function niceStep(raw, integer) {
  if (!(raw > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  const n = raw / power;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * power;
  return integer ? Math.max(1, Math.round(step)) : step;
}

/** Round axis ticks from 0 up to just past `max`, about `count` of them. */
export function niceScale(max, { count = 4, integer = true } = {}) {
  if (!(max > 0)) return { max: integer ? 4 : 1, ticks: integer ? [0, 1, 2, 3, 4] : [0, 0.25, 0.5, 0.75, 1] };
  const step = niceStep(max / count, integer);
  const top = Math.ceil(max / step - 1e-9) * step;
  const ticks = [];
  for (let k = 0; k * step <= top + step / 1000; k += 1) ticks.push(Number((k * step).toFixed(6)));
  return { max: top, ticks };
}

/** Which day indexes get a label under the axis: evenly spaced, always the first and the last. */
export function labelIndexes(n, room) {
  if (n <= 0) return [];
  if (n === 1) return [0];
  const most = Math.max(2, room);
  const step = Math.max(1, Math.ceil((n - 1) / (most - 1)));
  const out = [];
  for (let i = 0; i < n; i += step) out.push(i);
  const last = n - 1;
  if (out[out.length - 1] !== last) {
    // The last day always gets its label; the regular one before it gives way so the two never touch.
    if (out.length > 1) out.pop();
    out.push(last);
  }
  return out;
}

/**
 * A line chart over days. series: [{name, values}] (at most three, in slot order), days: ["2026-12-01", ...].
 * format: how a value reads. The table under it (behind "Show table") lists every day.
 */
export function lineChart({ title, days, series, format = f.num, integer = true, height = 220, note = null }) {
  const shown = series.slice(0, MAX_SERIES);
  const titleId = uid("chart");
  const tableId = uid("chart-table");
  const hintId = uid("chart-hint");
  const plot = h("div", { class: "plot" });
  const tip = h("div", { class: "tooltip", hidden: true });
  plot.append(tip);
  const tableBox = h(
    "div",
    { id: tableId, class: "chart-table", hidden: true },
    table({
      caption: `${title}, per day`,
      columns: [{ label: "Day", cell: (i) => f.dayLong(days[i]), nowrap: true }, ...shown.map((ser) => ({ label: ser.name, num: true, cell: (i) => format(ser.values[i] ?? 0) }))],
      rows: days.map((_, i) => i).reverse(),
    }),
  );
  const toggle = h("button", { type: "button", class: "btn btn-link", "aria-expanded": "false", "aria-controls": tableId }, "Show table");
  toggle.addEventListener("click", () => {
    const open = tableBox.hidden;
    tableBox.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "Hide table" : "Show table";
  });
  const legend =
    shown.length > 1
      ? h(
          "ul",
          { class: "legend" },
          shown.map((ser, k) => h("li", null, h("span", { class: `key-line s${k + 1}`, "aria-hidden": "true" }), ser.name)),
        )
      : null;
  const figure = h(
    "figure",
    { class: "chart", "aria-labelledby": titleId },
    h("div", { class: "chart-head" }, h("figcaption", { id: titleId, class: "chart-title" }, title), toggle),
    legend,
    plot,
    h("p", { id: hintId, class: "sr-only" }, "Arrow keys move along the days. The table has every value."),
    note ? h("p", { class: "chart-note" }, note) : null,
    tableBox,
  );

  let active = -1;
  let geometry = null;
  let lastWidth = 0;

  function draw(width) {
    const W = Math.max(260, Math.floor(width));
    const H = height;
    const n = days.length;
    const values = shown.flatMap((ser) => ser.values.map((x) => Number(x) || 0));
    const max = Math.max(0, ...values);
    const scale = niceScale(max, { integer });
    const tickText = (t) => (scale.max >= 10000 ? f.compact(t) : format(t));
    const labels = scale.ticks.map(tickText);
    const left = Math.max(28, Math.max(...labels.map((l) => String(l).length)) * 7 + 12);
    const right = 14;
    const top = 12;
    const bottom = 28;
    const pw = W - left - right;
    const ph = H - top - bottom;
    const x = (i) => left + (n <= 1 ? pw / 2 : (i * pw) / (n - 1));
    const y = (val) => top + ph - ((Number(val) || 0) / scale.max) * ph;
    geometry = { x, y, left, pw, n, W };

    const svg = s("svg", {
      class: "chart-svg",
      width: W,
      height: H,
      viewBox: `0 0 ${W} ${H}`,
      role: "img",
      "aria-label": `${title}: ${shown.map((ser) => `${ser.name}, ${format(ser.values.reduce((a, b) => a + (Number(b) || 0), 0))} in all`).join("; ")}.`,
      "aria-describedby": hintId,
      tabindex: "0",
    });
    scale.ticks.forEach((t, k) => {
      svg.append(s("line", { x1: left, x2: W - right, y1: y(t), y2: y(t), class: t === 0 ? "axis" : "gridline" }));
      svg.append(s("text", { x: left - 8, y: y(t), class: "tick", "text-anchor": "end", "dominant-baseline": "middle" }, labels[k]));
    });
    for (const i of labelIndexes(n, Math.floor(pw / 64))) {
      const anchor = n > 1 && i === 0 ? "start" : n > 1 && i === n - 1 ? "end" : "middle";
      svg.append(s("text", { x: x(i), y: H - 8, class: "tick", "text-anchor": anchor }, f.dayLabel(days[i])));
    }
    shown.forEach((ser, k) => {
      const points = ser.values.map((val, i) => `${x(i).toFixed(1)},${y(val).toFixed(1)}`);
      if (shown.length === 1 && n > 1) {
        svg.append(s("path", { class: `area s${k + 1}`, d: `M${x(0)},${y(0)} L${points.join(" L")} L${x(n - 1)},${y(0)} Z` }));
      }
      svg.append(s("path", { class: `line s${k + 1}`, d: `M${points.join(" L")}` }));
      const last = n - 1;
      if (last >= 0) svg.append(s("circle", { class: `dot s${k + 1}`, cx: x(last), cy: y(ser.values[last]), r: 4 }));
    });
    const cross = s("line", { class: "crosshair", x1: 0, x2: 0, y1: top, y2: top + ph, visibility: "hidden" });
    svg.append(cross);
    const marks = shown.map((_, k) => {
      const c = s("circle", { class: `dot s${k + 1}`, r: 4, cx: 0, cy: 0, visibility: "hidden" });
      svg.append(c);
      return c;
    });
    const hit = s("rect", { class: "hit", x: left - 6, y: top, width: pw + 12, height: ph + 6 });
    svg.append(hit);

    function index(clientX) {
      const box = svg.getBoundingClientRect();
      const px = ((clientX - box.left) / box.width) * W;
      if (n <= 1) return 0;
      return Math.min(n - 1, Math.max(0, Math.round(((px - left) / pw) * (n - 1))));
    }
    hit.addEventListener("pointermove", (event) => show(index(event.clientX)));
    hit.addEventListener("pointerdown", (event) => show(index(event.clientX)));
    hit.addEventListener("pointerleave", () => {
      if (document.activeElement !== svg) hide();
    });
    svg.addEventListener("focus", () => show(active >= 0 ? active : n - 1));
    svg.addEventListener("blur", hide);
    svg.addEventListener("keydown", (event) => {
      const moves = { ArrowLeft: -1, ArrowRight: 1, Home: -Infinity, End: Infinity };
      if (!(event.key in moves)) return;
      event.preventDefault();
      const step = moves[event.key];
      const next = step === -Infinity ? 0 : step === Infinity ? n - 1 : Math.min(n - 1, Math.max(0, (active < 0 ? n - 1 : active) + step));
      show(next);
    });

    function show(i) {
      if (n === 0) return;
      active = i;
      cross.setAttribute("x1", x(i));
      cross.setAttribute("x2", x(i));
      cross.setAttribute("visibility", "visible");
      shown.forEach((ser, k) => {
        marks[k].setAttribute("cx", x(i));
        marks[k].setAttribute("cy", y(ser.values[i]));
        marks[k].setAttribute("visibility", "visible");
      });
      tip.replaceChildren(
        h("p", { class: "tt-day" }, f.dayLong(days[i])),
        ...shown.map((ser, k) => h("p", { class: "tt-row" }, h("span", { class: `key-line s${k + 1}`, "aria-hidden": "true" }), h("strong", null, format(ser.values[i] ?? 0)), h("span", { class: "tt-name" }, ser.name))),
      );
      tip.hidden = false;
      const box = svg.getBoundingClientRect();
      const scaleX = box.width / W;
      const at = x(i) * scaleX;
      const tipWidth = tip.offsetWidth || 160;
      const leftPx = at + 14 + tipWidth > box.width ? at - 14 - tipWidth : at + 14;
      tip.style.left = `${Math.max(0, leftPx)}px`;
      tip.style.top = "6px";
    }
    function hide() {
      cross.setAttribute("visibility", "hidden");
      marks.forEach((m) => m.setAttribute("visibility", "hidden"));
      tip.hidden = true;
    }
    return svg;
  }

  const observer = new ResizeObserver((entries) => {
    if (!plot.isConnected) {
      observer.disconnect();
      return;
    }
    const width = Math.floor(entries[0].contentRect.width);
    if (!width || width === lastWidth) return;
    lastWidth = width;
    const old = plot.querySelector("svg");
    const svg = draw(width);
    if (old) old.replaceWith(svg);
    else plot.prepend(svg);
  });
  observer.observe(plot);
  return figure;
}

/**
 * Ranked bars as a table: one row per thing, the bar and its number at the tip, then any extra
 * columns. rows: [{label, value, href}]; extra: [{label, cell, num}].
 */
export function barTable({ caption, labelHeader = "Name", valueLabel, rows, extra = [], format = f.num, empty = "Nothing yet.", showCaption = true }) {
  if (!rows.length) return table({ caption, captionVisible: showCaption, columns: [], rows, empty });
  const max = Math.max(0, ...rows.map((r) => Number(r.value) || 0)) || 1;
  return table({
    caption,
    captionVisible: showCaption,
    columns: [
      { label: labelHeader, cell: (r) => (r.href ? h("a", { href: r.href }, r.label) : r.label), wide: true },
      {
        label: valueLabel,
        cell: (r) => {
          const bar = h("span", { class: "bar s1", "aria-hidden": "true" });
          bar.style.setProperty("--r", String((Number(r.value) || 0) / max));
          return h("span", { class: "bar-track" }, bar, h("span", { class: "bar-value" }, format(r.value)));
        },
      },
      ...extra,
    ],
    rows,
  });
}
