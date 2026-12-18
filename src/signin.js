// The sign-in form, this app's own way in: email and password, then the authenticator app's code.
// A staff account without an app sets one up here and saves its recovery codes. Each step replaces
// the last inside one box; nothing is kept but the key at the end (auth.js).

import { groupSecret, MESSAGES, postSignIn, recoveryText, safeQr, sessionFrom, START_AGAIN } from "./auth.js";
import { announce, append, h, uid } from "./dom.js";
import { field } from "./ui.js";

/**
 * Shows the form in `root` until a staff member is signed in, then calls onSignedIn(session).
 * `reason` is a message to show first (a key of MESSAGES, such as signed_out).
 */
export function showSignIn(root, { apiBase, reason = null, onSignedIn }) {
  const site = new URL(apiBase).host;
  const box = h("main", { id: "main", tabindex: "-1", class: "signin" });
  root.replaceChildren(box);
  document.title = "Sign in · JobPrepping admin";
  passwordStep(reason ? MESSAGES[reason] || null : null, "");

  function passwordStep(message, email) {
    const form = stepForm({
      fields: [
        { name: "email", label: "Email", type: "email", value: email, autocomplete: "username" },
        { name: "password", label: "Password", type: "password", autocomplete: "current-password" },
      ],
      submitLabel: "Sign in",
      async onSubmit(values, ui) {
        const answer = await postSignIn(apiBase, "password", { email: values.email, password: values.password });
        if (answer.code) {
          if (answer.field !== "email") ui.clear("password");
          return ui.fail(answer.message, answer.field);
        }
        const { data } = answer;
        if (data.step === "code" && data.ticket) return codeStep(data.ticket, values.email);
        if (data.step === "setup" && data.ticket && data.secret) return setupStep(data, values.email);
        const session = sessionFrom(data);
        if (session) return onSignedIn(session);
        return ui.fail(MESSAGES.unreachable, null);
      },
    });
    show(null, form, message);
    form.querySelector(email ? "#signin-password" : "#signin-email").focus();
  }

  function codeStep(ticket, email) {
    const form = stepForm({
      fields: [{ name: "code", label: "Code from your authenticator app", hint: "Or one of your recovery codes.", autocomplete: "one-time-code" }],
      submitLabel: "Sign in",
      startAgain: () => passwordStep(null, email),
      async onSubmit(values, ui) {
        const answer = await postSignIn(apiBase, "code", { ticket, code: values.code });
        if (answer.code && START_AGAIN.has(answer.code)) return passwordStep(answer.message, email);
        if (answer.code) {
          ui.clear("code");
          return ui.fail(answer.message, answer.field || "code");
        }
        const session = sessionFrom(answer.data);
        return session ? onSignedIn(session) : ui.fail(MESSAGES.unreachable, null);
      },
    });
    show("Enter your code", form, null);
    form.querySelector("#signin-code").focus();
    announce("Password accepted. Enter the code from your authenticator app.");
  }

  function setupStep(data, email) {
    const qr = safeQr(data.qr);
    const form = stepForm({
      fields: [{ name: "code", label: "6-digit code from the app", autocomplete: "one-time-code", inputmode: "numeric" }],
      submitLabel: "Turn on and sign in",
      startAgain: () => passwordStep(null, email),
      before: h(
        "ol",
        { class: "setup-steps" },
        h(
          "li",
          null,
          h("p", null, "Scan this code with an authenticator app, such as Google Authenticator, Microsoft Authenticator or 1Password."),
          qr ? h("img", { class: "qr", src: qr, width: 200, height: 200, alt: "QR code for your authenticator app" }) : null,
          h("p", null, "Or type this key: ", h("code", { class: "setup-key" }, groupSecret(data.secret))),
        ),
        h("li", null, h("p", null, "Enter the code the app shows.")),
      ),
      async onSubmit(values, ui) {
        const answer = await postSignIn(apiBase, "setup", { ticket: data.ticket, code: values.code });
        if (answer.code && START_AGAIN.has(answer.code)) return passwordStep(answer.message, email);
        if (answer.code) {
          ui.clear("code");
          return ui.fail(answer.message, answer.field || "code");
        }
        const session = sessionFrom(answer.data);
        if (!session) return ui.fail(MESSAGES.unreachable, null);
        return recoveryStep(session, Array.isArray(answer.data.recoveryCodes) ? answer.data.recoveryCodes : [], email);
      },
    });
    show("Set up two-factor", form, null, "Staff accounts need an authenticator app. Add one to finish signing in.");
    form.querySelector("#signin-code").focus();
    announce("Password accepted. Set up an authenticator app.");
  }

  function recoveryStep(session, codes, email) {
    const copy = h("button", { type: "button", class: "btn btn-secondary" }, "Copy");
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(codes.join("\n"));
        copy.textContent = "Copied";
        announce("Copied.");
      } catch {
        announce("Copying didn't work. Select the codes and copy them.");
      }
    });
    const download = h("button", { type: "button", class: "btn btn-secondary" }, "Download");
    download.addEventListener("click", () => {
      const url = URL.createObjectURL(new Blob([recoveryText(codes, email, site)], { type: "text/plain" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "jobprepping-admin-recovery-codes.txt";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      announce("Downloaded.");
    });
    const form = stepForm({
      fields: [{ name: "saved", label: "I've saved these codes", type: "checkbox" }],
      submitLabel: "Continue",
      before: [
        h("ul", { class: "codes", "aria-label": "Recovery codes" }, codes.map((code) => h("li", null, h("code", null, code)))),
        h("div", { class: "actions" }, copy, download),
      ],
      async onSubmit(values, ui) {
        if (!values.saved) return ui.fail(MESSAGES.saved, "saved");
        return onSignedIn(session);
      },
    });
    show("Save your recovery codes", form, null, "If you lose your phone, each code signs you in once. The app is on: you'll need it from now on.");
    box.querySelector("h2").focus();
    announce("Two-factor is on. Save your recovery codes.");
  }

  /** The box: the app's name, the step's heading, an optional line, any message, the form. */
  function show(heading, form, message, line = null) {
    const error = form.querySelector(".signin-error");
    if (message) {
      error.querySelector("p").textContent = message;
      error.hidden = false;
    }
    box.replaceChildren();
    append(box, [
      h("h1", null, "JobPrepping admin"),
      heading ? h("h2", { tabindex: "-1" }, heading) : null,
      line ? h("p", { class: "signin-line" }, line) : null,
      form,
    ]);
  }
}

/**
 * One step's form: its fields, an error area, the main button and "Start again". `onSubmit`
 * gets the trimmed values (passwords untrimmed) and {fail, clear}; required fields are checked
 * first. The button never turns disabled: a second press while waiting does nothing.
 */
function stepForm({ fields, submitLabel, onSubmit, startAgain = null, before = null }) {
  const errorId = uid("signin-error");
  const error = h("div", { id: errorId, class: "notice notice-error signin-error", role: "alert", hidden: true }, h("p"));
  const inputs = {};
  const rows = fields.map((fd) => {
    const id = `signin-${fd.name}`;
    if (fd.type === "checkbox") {
      const input = h("input", { type: "checkbox", id, name: fd.name, required: true, "aria-required": "true" });
      inputs[fd.name] = input;
      return h("div", { class: "check" }, input, h("label", { for: id }, fd.label));
    }
    const input = h("input", {
      type: fd.type || "text",
      id,
      name: fd.name,
      value: fd.value || null,
      required: true,
      "aria-required": "true",
      autocomplete: fd.autocomplete,
      inputmode: fd.inputmode,
      autocapitalize: fd.type === "password" ? null : "none",
      spellcheck: "false",
      maxlength: fd.type === "password" ? 1024 : fd.name === "code" ? 64 : 254,
    });
    inputs[fd.name] = input;
    return field(id, fd.label, input, fd.hint);
  });
  const send = h("button", { type: "submit", class: "btn btn-primary" }, submitLabel);
  const again = startAgain ? h("button", { type: "button", class: "btn btn-link" }, "Start again") : null;
  if (again) again.addEventListener("click", startAgain);
  const form = h("form", { class: "signin-form", novalidate: true }, before, error, ...rows, h("div", { class: "actions" }, send, again));

  let busy = false;
  const ui = {
    fail(message, name) {
      error.querySelector("p").textContent = message;
      error.hidden = false;
      const input = name ? inputs[name] : null;
      if (input) {
        input.setAttribute("aria-invalid", "true");
        input.setAttribute("aria-errormessage", errorId);
        input.focus();
      }
    },
    clear(name) {
      if (inputs[name]) inputs[name].value = "";
    },
  };
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    error.hidden = true;
    const values = {};
    for (const fd of fields) {
      const input = inputs[fd.name];
      input.removeAttribute("aria-invalid");
      input.removeAttribute("aria-errormessage");
      values[fd.name] = fd.type === "checkbox" ? input.checked : fd.type === "password" ? input.value : input.value.trim();
    }
    const missing = fields.find((fd) => fd.type !== "checkbox" && !values[fd.name]);
    if (missing) return ui.fail(MESSAGES[missing.name] || MESSAGES.code, missing.name);
    busy = true;
    form.setAttribute("aria-busy", "true");
    send.textContent = "Signing in…";
    try {
      await onSubmit(values, ui);
    } finally {
      busy = false;
      form.removeAttribute("aria-busy");
      send.textContent = submitLabel;
    }
  });
  return form;
}
