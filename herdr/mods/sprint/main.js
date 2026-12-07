// My open-sprint Jira tickets, via acli.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, theme, notify, checking, layout, run } from "herdr";

const ACLI = ["acli", "/opt/homebrew/bin/acli", "/usr/local/bin/acli"];
const JQL = "assignee = currentUser() AND sprint in openSprints() ORDER BY Rank";
const ORDER = { indeterminate: 0, new: 1, done: 2 };

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;
// Folded is the block shrunk to its heading; the layout keeps it, so it survives restarts.
const HEADING = 31;
const folded = () => (find(layout(), "sprint")?.size?.px ?? Infinity) <= HEADING;

// The GUI app's PATH may lack Homebrew: try each path, moving on when it isn't there.
async function acli(args, timeout) {
  let last;
  for (const bin of ACLI) {
    try {
      const r = await exec(bin, args, { timeout });
      if (r.code !== 127) return r;
    } catch (e) { last = e; }
  }
  throw last ?? new Error("acli not found");
}

const reason = (r) => r.stderr.split("\n").map(s => s.trim()).find(Boolean) || `acli exited ${r.code}`;

export default class Sprint extends View {
  init(_props, cx) {
    this.items = null; this.error = null; this.loading = false;
    if (checking()) return;
    this.refresh(cx);
    cx.timer.every(300000, cx => this.refresh(cx));
  }

  refresh(cx) {
    if (this.loading) return;
    this.loading = true; this.error = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const r = await acli(["jira", "workitem", "search", "--jql", JQL, "--fields", "key,summary,status", "--json", "--paginate"], 60000);
        if (r.code !== 0) throw new Error(reason(r));
        let data;
        try { data = JSON.parse(r.stdout); } catch { throw new Error("acli returned invalid JSON"); }
        if (!Array.isArray(data)) throw new Error("acli returned an unexpected result");
        const rank = (i) => ORDER[i.cat] ?? 1;
        const items = data.map(i => ({ key: i.key, summary: String(i.fields?.summary ?? ""), status: String(i.fields?.status?.name ?? ""), cat: i.fields?.status?.statusCategory?.key }))
          .sort((a, b) => rank(a) - rank(b));
        if (items.some(i => typeof i.key !== "string" || !i.key)) throw new Error("acli returned a ticket without a key");
        this.items = items;
      } catch (e) {
        this.error = e?.message || String(e);
      } finally {
        this.loading = false;
        cx.notify();
      }
    });
  }

  open(key, cx) {
    cx.spawn(async () => {
      try {
        const r = await acli(["jira", "workitem", "view", key, "--web"], 30000);
        if (r.code !== 0) throw new Error(reason(r));
      } catch (e) {
        notify({ title: `Couldn't open ${key}`, body: e?.message || String(e), level: "error" });
      }
    });
  }

  render(_props, _cx) {
    const t = theme(), collapsed = narrow(), fold = folded();
    const dot = (i) => div().size(8).flex_none().rounded_full().bg(i.cat === "done" ? t.done : i.cat === "indeterminate" ? t.working : t.muted);
    const note = (text, color) => div().id(`sprint-note-${text.length}`).h(24).flex_none().px(8).flex().items_center().text_size(12).text_color(color).tooltip(text).child(div().min_w(0).truncate().child(text));
    const row = (i) => {
      const tip = `${i.key} ${i.summary} (${i.status})`;
      return h_flex().id(`sprint-${i.key}`).h(collapsed ? 24 : 28).flex_none().px(collapsed ? 0 : 8).gap(8).items_center()
        .when(collapsed, el => el.justify_center()).rounded(6).cursor_pointer().hover(s => s.bg(t.hover)).tooltip(tip)
        .text_color(i.cat === "done" ? t.dim : t.foreground)
        .on_click((_e, cx) => this.open(i.key, cx))
        .child(dot(i))
        .children(collapsed ? [] : [div().flex_none().text_size(12).text_color(t.dim).child(i.key), div().flex_1().min_w(0).truncate().child(i.summary)]);
    };
    const button = (id, tip, act, icon) => div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6)
      .hover(s => s.bg(t.hover).text_color(t.foreground)).tooltip(tip).on_click((_e, cx) => act(cx)).child(icon);
    const items = this.items ?? [];
    // Top border like Agents', so the resizable edge above reads as a divider.
    return v_flex().size_full().min_h(0).bg(t.chrome).border_t(1).border_color(t.border).text_size(13)
      .child(h_flex().id("sprint-heading").h(HEADING).flex_none().pl(collapsed ? 0 : 16).pr(collapsed ? 0 : 10).items_center().justify_between().when(collapsed, el => el.justify_center())
        .text_size(11.5).text_color(t.dim)
        .children(collapsed ? [] : ["Sprint"])
        .child(h_flex().flex_none()
          .children(collapsed ? [] : [button("sprint-refresh", "Refresh", cx => this.refresh(cx),
            svg("mods/sprint/refresh.svg").size(12).when(this.loading, el => el.spin(900)))])
          .child(button("sprint-fold", fold ? "Show" : "Hide", () => run("layout.resize", fold ? { id: "sprint", weight: 1 } : { id: "sprint", px: HEADING }),
            svg(`mods/workspace-chrome/chevron-${fold ? "right" : "down"}.svg`).size(12)))))
      .children(fold ? [] : [v_flex().id("sprint-list").flex_1().min_h(0).px(collapsed ? 0 : 8).pb(14).overflow_y_scrollbar()
        .children(this.error ? [collapsed ? div().id("sprint-error").size(8).mx_auto().my(8).rounded_full().bg(t.blocked).tooltip(this.error) : note(this.error, t.blocked)] : [])
        .children(!collapsed && this.items === null && this.loading ? [note("Loading…", t.dim)] : [])
        .children(!collapsed && !this.error && this.items?.length === 0 ? [note("No tickets in the current sprint", t.dim)] : [])
        .children(items.map(row))]);
  }
}
