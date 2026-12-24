import { lineChart } from "../charts.js";
import { h } from "../dom.js";
import * as f from "../format.js";
import { card, facts, filters, grid, onOff, pageHeader, periodField, table, tiles } from "../ui.js";
import { daysFrom, periodText, personLink } from "./common.js";

export async function render({ api, params, go }) {
  const days = daysFrom(params);
  const b = await api.get("billing", { days });
  // An API from before payments moved to Polar calls the paid orders `invoices`.
  const orders = b.orders ?? b.invoices;
  const sw = b.switches;
  const per = b.credits.perDay;
  const inPeriod = `in ${days} days`;

  return h(
    "div",
    null,
    pageHeader("Billing and credits", periodText(b.period)),
    filters(periodField(days, (n) => go("billing", { days: n }))),
    tiles([
      { label: "Credits people hold", value: f.num(b.credits.outstanding), sub: `${f.num(b.credits.accountsWithCredits)} accounts` },
      { label: "Paid orders", value: f.num(orders.count), sub: inPeriod },
      { label: "Paid", value: f.cents(orders.amountCents), sub: inPeriod },
      { label: "Active plans", value: f.num(b.subscriptions.active.length) },
    ]),
    grid(
      card(
        "Switches",
        facts([
          ["Credits enforced", onOff(sw.creditsEnforced)],
          ["Payments (Polar) set up", onOff(sw.paymentsConfigured)],
          ["Test purchases", onOff(sw.testPurchases)],
          ["Free credits for a new account", f.num(sw.freeCredits)],
        ]),
      ),
      card(
        "Credit changes",
        table({
          caption: `Credit changes by kind, ${inPeriod}`,
          empty: `No credit changes ${inPeriod}.`,
          rows: b.credits.byKind,
          columns: [
            { label: "Kind", cell: (r) => f.words(r.kind) },
            { label: "Total", num: true, cell: (r) => f.signed(r.total) },
          ],
        }),
      ),
    ),
    card(
      "Credits per day",
      lineChart({
        title: "Granted, spent and refunded",
        days: per.map((d) => d.day),
        series: [
          { name: "Granted", values: per.map((d) => d.granted) },
          { name: "Spent", values: per.map((d) => d.spent) },
          { name: "Refunded", values: per.map((d) => d.refunded) },
        ],
      }),
    ),
    grid(
      card(
        "Plans",
        table({
          caption: "Plans by status",
          captionVisible: true,
          empty: "No plans yet.",
          rows: b.subscriptions.byStatus,
          columns: [
            { label: "Plan", cell: (r) => `${f.words(r.plan)}${r.interval ? ` (${r.interval})` : ""}` },
            { label: "Status", cell: (r) => f.words(r.status) },
            { label: "Accounts", num: true, cell: (r) => f.num(r.count) },
          ],
        }),
        table({
          caption: "Active plans",
          captionVisible: true,
          empty: "No active plans.",
          rows: b.subscriptions.active,
          columns: [
            { label: "Person", cell: (r) => personLink(r.user) },
            { label: "Plan", cell: (r) => `${f.words(r.plan)} (${r.interval})${r.test ? ", test" : ""}` },
            { label: "Status", cell: (r) => f.words(r.status) },
            { label: "Renews or ends", nowrap: true, cell: (r) => `${f.dateOnly(r.periodEnd)}${r.cancelAtPeriodEnd ? ", cancelled" : ""}` },
          ],
        }),
      ),
      card(
        "Polar events",
        table({
          caption: "Newest Polar events",
          empty: "None received.",
          rows: b.polarEvents,
          columns: [
            { label: "Event", cell: (e) => h("span", { class: "mono" }, e.type) },
            { label: "Received", nowrap: true, cell: (e) => f.dateTime(e.receivedAt) },
            { label: "Outcome", cell: (e) => f.words(e.outcome) },
          ],
        }),
      ),
    ),
    card(
      "Ledger",
      table({
        caption: "The newest 50 credit changes",
        captionVisible: true,
        empty: "No credit changes.",
        rows: b.recentLedger,
        columns: [
          { label: "When", nowrap: true, cell: (r) => f.dateTime(r.at) },
          { label: "Person", cell: (r) => personLink(r.user) },
          { label: "Change", num: true, cell: (r) => f.signed(r.delta) },
          { label: "Kind", cell: (r) => f.words(r.kind) },
          { label: "Pool", cell: (r) => f.words(r.pool) },
          { label: "Reason", cell: (r) => r.reason },
        ],
      }),
    ),
  );
}
