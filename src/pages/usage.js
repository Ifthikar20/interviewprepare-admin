import { lineChart } from "../charts.js";
import { h } from "../dom.js";
import * as f from "../format.js";
import { card, field, filters, notice, pageHeader, periodField, select, table } from "../ui.js";
import { daysFrom, periodText } from "./common.js";

const EVENT_NAMES = {
  "*": "All events",
  page_view: "Page views",
  search_open: "Search opened",
  interview_join: "Interview joined",
  subscribe_click: "Subscribe clicked",
};

const nameOf = (event) => EVENT_NAMES[event.event] || event.label || event.event;

export async function render({ api, params, go }) {
  const days = daysFrom(params);
  const data = await api.get("usage", { days });
  const events = data.events || [];
  const chosen = events.find((e) => e.event === params.get("event")) || events[0];
  const query = { days, event: chosen && chosen.event !== "*" ? chosen.event : "" };

  return h(
    "div",
    null,
    pageHeader("Usage", periodText(data.period)),
    data.enabled ? null : notice("Usage records are switched off on the site (ANALYTICS_ENABLED)."),
    filters(
      periodField(days, (n) => go("usage", { ...query, days: n })),
      field("filter-event", "Event", select("filter-event", events.map((e) => [e.event, nameOf(e)]), chosen?.event, (value) => go("usage", { ...query, event: value === "*" ? "" : value }))),
    ),
    card(
      "Every event",
      table({
        caption: "Usage events",
        rows: events,
        columns: [
          { label: "Event", cell: nameOf },
          { label: "Count", num: true, cell: (e) => f.num(e.count) },
          { label: "Most people in a day", num: true, cell: (e) => f.num(e.peopleMaxDay) },
          { label: "Most visitors in a day", num: true, cell: (e) => f.num(e.visitorsMaxDay) },
        ],
      }),
      h("p", { class: "hint" }, data.note || "", data.updatedAt ? ` Last counted ${f.ago(data.updatedAt)}.` : ""),
    ),
    chosen
      ? card(
          nameOf(chosen),
          lineChart({ title: "Count per day", days: chosen.perDay.map((d) => d.day), series: [{ name: "Count", values: chosen.perDay.map((d) => d.count) }] }),
          lineChart({
            title: "People and visitors per day",
            days: chosen.perDay.map((d) => d.day),
            series: [
              { name: "Signed-in people", values: chosen.perDay.map((d) => d.people) },
              { name: "Visitors", values: chosen.perDay.map((d) => d.visitors) },
              { name: "Returning visitors", values: chosen.perDay.map((d) => d.returning) },
            ],
          }),
        )
      : null,
  );
}
