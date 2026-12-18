// The pieces every page is made of: headings, cards, tiles, fact lists, tables, filters, buttons,
// dialogs and messages.

import { announce, h, none, s, uid } from "./dom.js";
import * as f from "./format.js";

/** A value, or the "none" mark when there is nothing to show. */
export function v(value, label) {
  if (value === null || value === undefined || value === "") return none(label);
  return value;
}

export function pageHeader(title, ...sub) {
  return h(
    "div",
    { class: "page-head" },
    h("h1", { tabindex: "-1" }, title),
    sub.filter(Boolean).length ? h("p", { class: "page-sub" }, ...sub) : null,
  );
}

export function card(title, ...children) {
  const id = uid("card");
  return h("section", { class: "card", "aria-labelledby": id }, h("h2", { id }, title), ...children);
}

export function subhead(title) {
  return h("h3", { class: "subhead" }, title);
}

export function grid(...children) {
  return h("div", { class: "grid" }, ...children);
}

/** A row of figures: [{label, value, sub, href}] (value already formatted). */
export function tiles(items) {
  return h(
    "dl",
    { class: "tiles" },
    items.filter(Boolean).map((t) =>
      h(
        "div",
        { class: "tile" },
        h("dt", null, t.label),
        h("dd", { class: "tile-value" }, t.href && t.value !== null ? h("a", { href: t.href }, t.value) : v(t.value)),
        t.sub ? h("dd", { class: "tile-sub" }, t.sub) : null,
      ),
    ),
  );
}

/** Label and value pairs: [["Joined", "Dec 1, 2026"], ...]; nulls are skipped. */
export function facts(pairs) {
  return h(
    "dl",
    { class: "facts" },
    pairs.filter(Boolean).map(([label, value]) => h("div", null, h("dt", null, label), h("dd", null, v(value)))),
  );
}

/**
 * A data table. columns: [{label, cell: (row) => value, num, wide}]. The first column heads its row.
 * Wide tables scroll sideways inside their own focusable region.
 */
export function table({ caption, columns, rows, empty = "Nothing here yet.", captionVisible = false }) {
  if (!rows || !rows.length) {
    const none = h("p", { class: "empty" }, empty);
    return captionVisible ? h("div", null, h("p", { class: "caption" }, caption), none) : none;
  }
  const capId = uid("tbl");
  const cls = (c) => [c.num ? "num" : "", c.wide ? "wide" : "", c.nowrap ? "nowrap" : ""].filter(Boolean).join(" ") || null;
  const body = rows.map((row) =>
    h(
      "tr",
      null,
      columns.map((c, i) => {
        const content = v(c.cell(row));
        return i === 0 ? h("th", { scope: "row", class: cls(c) }, content) : h("td", { class: cls(c) }, content);
      }),
    ),
  );
  return h(
    "div",
    { class: "table-wrap", role: "region", "aria-labelledby": capId, tabindex: "0" },
    h(
      "table",
      { class: "data" },
      h("caption", { id: capId, class: captionVisible ? "caption" : "sr-only" }, caption),
      h("thead", null, h("tr", null, columns.map((c) => h("th", { scope: "col", class: cls(c) }, c.label)))),
      h("tbody", null, body),
    ),
  );
}

export function link(text, target) {
  return text === null || text === undefined || text === "" ? null : h("a", { href: target }, text);
}

/** good, warning, critical or neutral, always with its word: never colour alone. */
export function status(kind, text) {
  const icon =
    kind === "good"
      ? s("svg", { viewBox: "0 0 16 16", width: 16, height: 16, "aria-hidden": "true", class: "status-icon" }, s("circle", { cx: 8, cy: 8, r: 7 }), s("path", { d: "M4.5 8.2l2.3 2.3 4.7-4.9", class: "status-mark" }))
      : kind === "neutral"
        ? s("svg", { viewBox: "0 0 16 16", width: 16, height: 16, "aria-hidden": "true", class: "status-icon" }, s("circle", { cx: 8, cy: 8, r: 7 }))
        : s("svg", { viewBox: "0 0 16 16", width: 16, height: 16, "aria-hidden": "true", class: "status-icon" }, s("circle", { cx: 8, cy: 8, r: 7 }), s("path", { d: "M8 4.2v4.6M8 11.2v.6", class: "status-mark" }));
  return h("span", { class: `status status-${kind}` }, icon, h("span", null, text));
}

export function onOff(value) {
  if (value === true) return "On";
  if (value === false) return "Off";
  return value === null || value === undefined ? null : String(value);
}

export function yesNo(value) {
  if (value === true) return "Yes";
  if (value === false) return "No";
  return null;
}

/** The filter row above the content it scopes. */
export function filters(...fields) {
  return h("div", { class: "filters" }, ...fields);
}

export function field(id, label, control, hint) {
  const hintId = hint ? `${id}-hint` : null;
  if (hintId) control.setAttribute("aria-describedby", hintId);
  return h("div", { class: "field" }, h("label", { for: id }, label), control, hint ? h("p", { id: hintId, class: "hint" }, hint) : null);
}

export function select(id, options, current, onChange) {
  return h(
    "select",
    { id, name: id, onchange: (e) => onChange(e.target.value) },
    options.map(([value, label]) => h("option", { value, selected: String(value) === String(current) }, label)),
  );
}

export const PERIODS = [
  [7, "Last 7 days"],
  [14, "Last 14 days"],
  [30, "Last 30 days"],
  [90, "Last 90 days"],
  [365, "Last 12 months"],
];

export function periodField(days, onChange) {
  return field("filter-period", "Period", select("filter-period", PERIODS, days, (value) => onChange(Number(value))));
}

export function pager({ page, pages, total }, makeHref, noun) {
  const count = h("span", { class: "pager-count" }, f.plural(total, noun));
  if (pages <= 1) return h("p", { class: "pager" }, count);
  return h(
    "nav",
    { class: "pager", "aria-label": `${noun} pages` },
    page > 1 ? h("a", { href: makeHref(page - 1), rel: "prev" }, "Previous page") : null,
    h("span", null, `Page ${page} of ${pages}`, " · ", count),
    page < pages ? h("a", { href: makeHref(page + 1), rel: "next" }, "Next page") : null,
  );
}

/**
 * A button that is never `disabled` (it stays focusable): when it can't be used it is
 * aria-disabled, says why next to it, and pressing it repeats the reason.
 */
export function button(label, onClick, { kind = "secondary", reason = null, id = null } = {}) {
  const reasonId = reason ? uid("why") : null;
  const btn = h("button", { type: "button", class: `btn btn-${kind}`, id, "aria-disabled": reason ? "true" : null, "aria-describedby": reasonId }, label);
  btn.addEventListener("click", (event) => {
    if (btn.getAttribute("aria-disabled") === "true") {
      event.preventDefault();
      if (reason) announce(reason);
      return;
    }
    onClick(event);
  });
  if (!reason) return btn;
  return h("span", { class: "btn-wrap" }, btn, h("span", { id: reasonId, class: "hint" }, reason));
}

export function notice(text, kind = "info") {
  return h("div", { class: `notice notice-${kind}` }, h("p", null, text));
}

export function errorBox(error, retry) {
  const message = error && error.message ? error.message : "Something went wrong.";
  return h(
    "div",
    { class: "notice notice-error", role: "alert" },
    h("p", null, message),
    retry ? button("Try again", retry) : null,
  );
}

// ---- dialogs -----------------------------------------------------------------------------------

/** A modal dialog. Esc closes it; focus goes back to what opened it. */
export function openDialog({ title, body, actions, onClose }) {
  const titleId = uid("dlg");
  const opener = document.activeElement;
  const dialog = h(
    "dialog",
    { class: "dialog", "aria-labelledby": titleId },
    h("h2", { id: titleId }, title),
    ...body,
    h("div", { class: "dialog-actions" }, ...actions),
  );
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (onClose) onClose();
    if (opener && document.contains(opener)) opener.focus();
  });
  document.body.append(dialog);
  dialog.showModal();
  const first = dialog.querySelector("input, select, textarea");
  (first || dialog.querySelector(".dialog-actions .btn"))?.focus();
  return dialog;
}

/**
 * Asks before anything that can't be undone: the confirm button only works once the box is ticked.
 * Resolves true when confirmed.
 */
export function confirmAction({ title, lines, tick, confirmLabel, danger = false }) {
  return new Promise((resolve) => {
    let confirmed = false;
    const boxId = uid("tick");
    const box = h("input", { type: "checkbox", id: boxId });
    const confirm = h("button", { type: "button", class: `btn ${danger ? "btn-danger" : "btn-primary"}`, "aria-disabled": "true" }, confirmLabel);
    const why = h("p", { class: "hint", id: uid("why") }, "Tick the box first.");
    confirm.setAttribute("aria-describedby", why.id);
    box.addEventListener("change", () => {
      confirm.setAttribute("aria-disabled", box.checked ? "false" : "true");
      why.hidden = box.checked;
    });
    const cancel = h("button", { type: "button", class: "btn btn-secondary" }, "Cancel");
    const dialog = openDialog({
      title,
      body: [...lines.map((line) => h("p", null, line)), h("div", { class: "check" }, box, h("label", { for: boxId }, tick)), why],
      actions: [confirm, cancel],
      onClose: () => resolve(confirmed),
    });
    confirm.addEventListener("click", () => {
      if (!box.checked) {
        announce("Tick the box first.");
        box.focus();
        return;
      }
      confirmed = true;
      dialog.close();
    });
    cancel.addEventListener("click", () => dialog.close());
  });
}

/**
 * A form in a dialog. fields: [{name, label, type, value, hint, required, min, max, maxlength}].
 * submit(values) returns a promise; an error from it is shown in the dialog, which stays open.
 * Resolves with submit's result, or null when cancelled.
 */
export function formDialog({ title, intro, fields, submitLabel, submit }) {
  return new Promise((resolve) => {
    let result = null;
    const errorId = uid("err");
    const error = h("p", { id: errorId, class: "form-error", role: "alert", hidden: true });
    const inputs = {};
    const rows = fields.map((fd) => {
      const id = uid(`f-${fd.name}`);
      const hintId = fd.hint ? `${id}-hint` : null;
      if (fd.type === "checkbox") {
        const input = h("input", { type: "checkbox", id, name: fd.name, checked: Boolean(fd.value), "aria-describedby": hintId });
        inputs[fd.name] = input;
        return h("div", { class: "check" }, input, h("label", { for: id }, fd.label), fd.hint ? h("p", { id: hintId, class: "hint" }, fd.hint) : null);
      }
      const input = h("input", {
        type: fd.type || "text",
        id,
        name: fd.name,
        value: fd.value ?? "",
        required: fd.required || null,
        "aria-required": fd.required ? "true" : null,
        min: fd.min,
        max: fd.max,
        maxlength: fd.maxlength,
        inputmode: fd.type === "number" ? "numeric" : null,
        autocomplete: "off",
        spellcheck: "false",
        "aria-describedby": hintId,
      });
      inputs[fd.name] = input;
      return h("div", { class: "field" }, h("label", { for: id }, fd.label, fd.required ? h("span", { class: "req" }, " (required)") : null), input, fd.hint ? h("p", { id: hintId, class: "hint" }, fd.hint) : null);
    });
    const send = h("button", { type: "submit", class: "btn btn-primary" }, submitLabel);
    const cancel = h("button", { type: "button", class: "btn btn-secondary" }, "Cancel");
    let busy = false;
    const form = h("form", { class: "dialog-form", novalidate: true }, intro ? h("p", null, intro) : null, ...rows, error, h("div", { class: "dialog-actions" }, send, cancel));
    const titleId = uid("dlg");
    const opener = document.activeElement;
    const dialog = h("dialog", { class: "dialog", "aria-labelledby": titleId }, h("h2", { id: titleId }, title), form);
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(result);
      if (opener && document.contains(opener)) opener.focus();
    });
    cancel.addEventListener("click", () => dialog.close());
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const values = {};
      for (const fd of fields) {
        const input = inputs[fd.name];
        input.removeAttribute("aria-invalid");
        values[fd.name] = fd.type === "checkbox" ? input.checked : input.value.trim();
      }
      const missing = fields.find((fd) => fd.required && fd.type !== "checkbox" && !values[fd.name]);
      if (missing) {
        showError(`${missing.label} is required.`, inputs[missing.name]);
        return;
      }
      busy = true;
      send.setAttribute("aria-disabled", "true");
      send.textContent = "Working…";
      try {
        result = await submit(values);
        dialog.close();
      } catch (err) {
        showError(err && err.message ? err.message : "That didn't work.", null);
      } finally {
        busy = false;
        send.removeAttribute("aria-disabled");
        send.textContent = submitLabel;
      }
    });
    function showError(message, input) {
      error.textContent = message;
      error.hidden = false;
      if (input) {
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-errormessage", errorId);
        input.focus();
      }
    }
    document.body.append(dialog);
    dialog.showModal();
    form.querySelector("input")?.focus();
  });
}

/** Shows a password once, with a copy button. Nothing keeps it after the dialog closes. */
export function showSecretOnce({ title, lines, label, secret }) {
  return new Promise((resolve) => {
    const id = uid("secret");
    const input = h("input", { id, type: "text", readonly: true, value: secret, class: "secret", autocomplete: "off", spellcheck: "false" });
    const copy = h("button", { type: "button", class: "btn btn-secondary" }, "Copy");
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(input.value);
        announce("Copied.");
        copy.textContent = "Copied";
      } catch {
        input.select();
        announce("Select the text and copy it.");
      }
    });
    const done = h("button", { type: "button", class: "btn btn-primary" }, "Done");
    const dialog = openDialog({
      title,
      body: [...lines.map((line) => h("p", null, line)), h("div", { class: "field" }, h("label", { for: id }, label), h("div", { class: "secret-row" }, input, copy))],
      actions: [done],
      onClose: () => {
        input.value = "";
        resolve();
      },
    });
    done.addEventListener("click", () => dialog.close());
    input.focus();
    input.select();
  });
}
