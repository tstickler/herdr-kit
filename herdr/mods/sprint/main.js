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

const ticket = (key, f) => ({ key, summary: String(f?.summary ?? ""), status: String(f?.status?.name ?? ""), cat: f?.status?.statusCategory?.key });
const rank = (i) => ORDER[i.cat] ?? 1;

// Top-level tickets, each story holding its subtasks in `kids`. A parent that isn't mine shows as a dim "ghost" row.
// A story sorts by its most active ticket, so a closed story with open subtasks stays up top.
function nest(items, parents) {
  const byKey = new Map(items.map(i => [i.key, { ...i, kids: [] }]));
  const tops = [];
  for (const i of [...byKey.values()]) {
    const p = parents[i.key];
    if (!p) { tops.push(i); continue; }
    let top = byKey.get(p.key);
    if (!top) { top = { ...p, ghost: true, kids: [] }; byKey.set(p.key, top); tops.push(top); }
    top.kids.push({ ...i, child: true, kids: [] });
  }
  const group = (i) => Math.min(rank(i), ...i.kids.map(rank));
  for (const i of tops) i.kids.sort((a, b) => rank(a) - rank(b));
  return tops.sort((a, b) => group(a) - group(b));
}

// Lanes by name where categories can't tell them apart (Blocked and Code Review are both "in progress").
const lane = (t, i) => /block/i.test(i.status) ? t.ansi1 : /review/i.test(i.status) ? t.ansi4
  : i.cat === "done" ? t.ansi2 : i.cat === "indeterminate" ? t.ansi3 : t.muted;

const reason = (r) => r.stderr.split("\n").map(s => s.trim()).find(Boolean) || `acli exited ${r.code}`;

export default class Sprint extends View {
  init(_props, cx) {
    this.items = null; this.error = null; this.loading = false;
    // Story key -> shown or not, once the user toggles it; until then a story starts folded once it and its subtasks are all done.
    this.expanded = {};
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
        const r = await acli(["jira", "workitem", "search", "--jql", JQL, "--fields", "key,summary,status,issuetype", "--json", "--paginate"], 60000);
        if (r.code !== 0) throw new Error(reason(r));
        let data;
        try { data = JSON.parse(r.stdout); } catch { throw new Error("acli returned invalid JSON"); }
        if (!Array.isArray(data)) throw new Error("acli returned an unexpected result");
        const items = data.map(i => ({ ...ticket(i.key, i.fields), sub: i.fields?.issuetype?.subtask === true }));
        if (items.some(i => typeof i.key !== "string" || !i.key)) throw new Error("acli returned a ticket without a key");
        // Search rejects the parent field, so each subtask's parent comes from view; a failed lookup leaves it top-level.
        const parents = {};
        await Promise.all(items.filter(i => i.sub).map(async i => {
          try {
            const r = await acli(["jira", "workitem", "view", i.key, "--fields", "parent", "--json"], 30000);
            const p = r.code === 0 ? JSON.parse(r.stdout)?.fields?.parent : null;
            if (typeof p?.key === "string" && p.key) parents[i.key] = ticket(p.key, p.fields);
          } catch {}
        }));
        this.items = nest(items, parents);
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
    const dot = (i) => div().size(i.child ? 6 : 8).flex_none().rounded_full().bg(lane(t, i));
    const note = (text, color) => div().id(`sprint-note-${text.length}`).h(24).flex_none().px(8).flex().items_center().text_size(12).text_color(color).tooltip(text).child(div().min_w(0).truncate().child(text));
    const shown = (i) => this.expanded[i.key] ?? [i, ...i.kids].some(k => k.cat !== "done");
    const chevron = (i) => div().id(`sprint-chevron-${i.key}`).size(12).flex_none().flex().items_center().justify_center()
      .children(i.kids.length ? [svg(`mods/workspace-chrome/chevron-${shown(i) ? "down" : "right"}.svg`).size(10)] : [])
      .when(i.kids.length > 0, el => el.text_color(t.dim).hover(s => s.text_color(t.foreground))
        .on_click((_e, cx) => { this.expanded[i.key] = !shown(i); cx.stop_propagation(); cx.notify(); }));
    const row = (i) => {
      const tip = `${i.key} ${i.summary} (${i.status})${i.ghost ? " · not in your sprint list" : ""}`;
      return h_flex().id(`sprint-${i.key}`).h(collapsed ? 24 : 28).flex_none().px(collapsed ? 0 : 8).when(i.child && !collapsed, el => el.pl(40)).gap(8).items_center()
        .when(collapsed, el => el.justify_center()).rounded(6).cursor_pointer().hover(s => s.bg(t.hover)).tooltip(tip)
        .text_color(i.cat === "done" || i.ghost ? t.dim : t.foreground)
        .on_click((_e, cx) => this.open(i.key, cx))
        .children(collapsed || i.child ? [] : [chevron(i)])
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
        .children(items.flatMap(i => [i, ...(shown(i) ? i.kids : [])]).map(row))]);
  }
}
