# herdr-kit

A Herdr setup for Claude Code and Codex where a lead agent breaks work into tasks and hands each one to a worker on the right
model for the job. A reviewer checks every diff, and nothing merges without your yes. This repo holds everything
generic. Each project adds short notes for the roles that need project detail.

## Writers: four tiers, staffed like a team

| Template | Model | Level | Use for |
|---|---|---|---|
| `writer-low` | Haiku, medium | Junior | One fully specified change: exact files, exact change, exact check. |
| `writer` | Sonnet, medium | Mid | A straightforward change across several files, nothing risky. The default. |
| `writer-high` | Opus, high | Senior | Many files in one or two modules, edits inside sensitive code, unknowns that can be reasoned through. |
| `writer-deep` | Opus, max | | Abstract work across modules, or changing how a sensitive flow behaves. |

**Pick by risk first, size second. When they disagree, risk wins.**

Sensitive by default: money and purchases, auth and account merges, migrations that change data, public or
shipped API contracts, and anything that can lose user data. A change to how one of these *behaves* goes to
`writer-deep`. An edit inside one that keeps its contract goes to `writer-high`. If a task can't be written
precisely enough for `writer-low`, it isn't a `writer-low` task.

## Reviewers and helpers

| Template | Model | Job |
|---|---|---|
| `reader` | Opus, medium | Reviews diffs from `writer-low` and `writer`. Read-only, except for one findings file. |
| `reader-high` | Opus, high | Reviews `writer-high` diffs. |
| `reader-deep` | Opus, max | Reviews `writer-deep` diffs. |
| `critique` | Opus, xhigh | Attacks a plan before it's built. Launched by `/critique`. |
| `design` | Opus, high | Proposes one design through a given lens. The design command compares the results. |
| `research` | Sonnet, medium | Answers a codebase question with path:line evidence, in the background. `/research`. |
| `spike` | Sonnet, medium | Throwaway prototype in its own worktree. `/spike` runs one per approach. |
| `council` | Opus, xhigh | One voice on a topic, then a rebuttal of the others. `/council` runs one per installed harness. |

## Codex workers (optional)

On a machine with `codex` on PATH, `install.sh` adds Codex writers, readers, and helper workers.

| Template | Codex model |
|---|---|
| `writer-low-codex` | Luna, medium |
| `writer-codex` | Terra, medium |
| `writer-high-codex` | Sol, high |
| `writer-deep-codex` | Astra, medium |
| `reader-codex` | Sol, medium |
| `reader-high-codex` | Astra, medium |
| `reader-deep-codex` | Astra, medium |
| `critique-codex` | Astra, medium |
| `council-codex` | Sol, high |
| `design-codex` | Astra, medium |
| `research-codex` | Terra, medium |
| `spike-codex` | Terra, medium |

Each template runs `codex --no-daemon -p herdr-<role>`,
and the install writes those profiles to `~/.codex/herdr-<role>.config.toml` with the model, effort, sandbox,
and `CLAUDE.md` as a fallback for `AGENTS.md`.

Codex readers, critics, designers, and researchers run sandboxed with network access for
`hc send`. Codex writers and Spike workers run without a sandbox so projects can build with Xcode and
SwiftPM, which start their own `sandbox-exec` process on macOS. Spike workers are instructed to work
in their assigned worktrees.

Machine-specific settings go in `~/.config/herdr-kit/local.env`, never in this repo. For example, when Codex goes
through a proxy that prefixes model ids:

```sh
CODEX_MODEL_PREFIX=global.openai.
```

## Antigravity workers (optional)

On a machine with Google's Antigravity CLI (`agy`) on PATH, `install.sh` adds the same twelve workers with an
`-agy` suffix. Select them with `writer=antigravity`, `reader=antigravity`, or `harness=antigravity`.

| Template | Model |
|---|---|
| `writer-low-agy` | Gemini 4 Neon, low |
| `writer-agy`, `reader-agy`, `research-agy`, `spike-agy` | Gemini 4 Neon, medium |
| `writer-high-agy`, `reader-high-agy`, `design-agy`, `council-agy` | Gemini 4 Neon, high |
| `writer-deep-agy`, `reader-deep-agy`, `critique-agy` | Gemini 4 Neon, xhigh |

Each template runs `herdr-agy --model <slug> --dangerously-skip-permissions`; `herdr-agy` trusts the start folder for that session only (`--settings`), so new worktrees skip the trust prompt. `agy` has no profiles, so the model
lives in the template. Readers stay read-only through their instructions, not a sandbox. `agy` reads
`AGENTS.md` and `GEMINI.md` but not `CLAUDE.md`; the templates tell workers to read it. The context-handoff
hook does not run in `agy` yet. Install `agy` with Google's installer, then sign in once by running `agy`.

## Lead and Epic in either harness

Run `./install.sh` for a first install or upgrade. It installs the shared commands and worker
resolver, configures each harness, and registers its Herdr menu entry. If you add Codex later,
rerun the same installer to pick up the Codex workers and menu entry.
Backups of Codex skills displaced by older installs remain under `~/.config/herdr-kit/skill-backups/`.
Run `codex login` if needed and choose **Sign in with ChatGPT** to use your subscription.

From a Herdr tab in your project, launch Claude for `/lead` and `/epic`, or Codex for `$lead` and
`$epic`. Both harnesses load the same workflows from `shared/workflows/` and use your
current session's model, reasoning effort, and permissions. Workers use their own templates.

Lead picks each worker's provider from plan usage just before it launches (`herdr-pick-workers`,
reading the Herdr usage mod's `usage.sh`). Claude writes unless it is at 85% of its 5-hour or
weekly limit. Codex or Antigravity, whichever has more room, reviews; when both are at 85%, the
writer's provider reviews. A worker that hits a limit is replaced by the next pick on its own.
Without the usage mod, Claude writes and Codex reviews.

Set `writer=` and `reader=` to override for a run, using `claude`, `codex` and `antigravity` or the
short forms `cc`, `cx` and `agy`. A missing template prompts you to choose another provider.

```text
/lead TICKET-123
$lead TICKET-123 writer=codex
$lead TICKET-123 writer=codex reader=claude
/lead TICKET-123 writer=cx reader=agy
```

Epic writes `level: low|medium|high|deep` on new tasks. Lead uses the level to pick a writer
template and uses the deep reviewer for deep tasks. Legacy `worker:` labels, including `-codex`
labels, supply the task level. The Lead invocation supplies the provider.

Epic in either harness uses the shared Critique command. Pass `harness=` to Epic to choose the plan
reviewer. Epic keeps the plan and pauses before task creation if critique is blocked. Retry with
another harness to continue from the same plan. Lead's `writer=` and `reader=` choices are separate.

### Long sessions

`herdr-handoff.sh` watches how much context Leads and workers use and has them hand off before they run out:

| | Soft: at the next stopping point | Hard: now | What happens |
|---|---|---|---|
| Worker | 400K tokens | 500K tokens | Writes a handoff; Lead starts a fresh worker from it |
| Lead | 500K tokens | 600K tokens | Writes a handoff, clears itself and carries on in the same terminal |

On a 1M window, that is 40% and 50% for workers, 50% and 60% for Lead. Codex records its window, so on a smaller
one the limits are at most 60% and 80% of it. Change them with `HERDR_HANDOFF_SOFT` and `HERDR_HANDOFF_HARD`, or
`HERDR_LEAD_HANDOFF_SOFT` and `HERDR_LEAD_HANDOFF_HARD`.

Lead clears itself with `herdr-clear-lead`, so its workers stay attached. It leaves an unsent draft in the input box
alone and tries again. You can also tell Lead to "hand off and clear" at any time. Each clear is logged in
`~/.local/state/herdr-kit/handoff/clear.log`. Claude Code and Codex Leads work the same way.

## Helper commands

Use Herdr's Claude and Codex menu entries, or type `claude` or `codex` in a new zsh or Bash terminal
inside Herdr. The installer connects those launches to the kit's session-specific entry points.
Ordinary agent launches use their usual command and skill lists. Existing custom menu launch
commands, shell functions, and aliases keep their precedence.

The first time you start Claude from Herdr's menu or run plain `claude` in a Herdr terminal, the
launcher opens the kit's entry-point directory if it still needs trust. Choose **Yes, I trust this
folder**, then exit that setup session. Claude saves your approval and the launcher opens your project.
Future launches go straight to the project.

Use `/critique`, `/design`, `/research`, and `/spike` in Claude, or `$critique`, `$design`,
`$research`, and `$spike` in Codex. They use the same instructions from `shared/commands/`.
Append `harness=claude`, `harness=codex`, or `harness=claude,codex` to select the worker harnesses.

| Command | Default | When both harnesses are selected |
|---|---|---|
| Critique | One reviewer from the opposite harness if available, otherwise one from the calling harness | Two independent reviews of the same plan |
| Design | The calling harness runs all three lenses | Each harness runs all three lenses, for six proposals |
| Research | One background worker from the calling harness | Choose one harness |
| Spike | The calling harness prototypes every approach | Each harness prototypes every approach in separate worktrees |

The worker resolver checks the executable and Herdr template immediately before launch. Explicit
selections must all be available. If a worker fails during the run, including when it hits a usage
cap, completed reports are retained and the failure is reported. Critique reports are written to a
fresh temporary directory so both reviewers can write them. The worker mappings live in
`harnesses.json` and can grow as more harnesses are added.

## From ticket to merge

1. **Epic** writes the spec and a plan, gets a critique, then defines tasks with one repo, one writer, an exact file list, and a `level:` each.
2. **Lead** plans and delegates. It selects the writer and reviewer using the level and provider options, then starts the writer in its own git worktree.
3. **The writer** makes the change, runs the tests, and reports back with `hc send`.
4. **The reviewer** checks the diff for real bugs and for the repo's own rules. A reviewer that has the [ponytail](https://github.com/DietrichGebert/ponytail) `ponytail-review` skill uses it.
5. **You** get one summary of the diff and its review from Lead. Nothing merges without your yes.
6. **Epic again** checks every acceptance criterion and shows a pass or fail table.

## Project notes

Every agent first runs `herdr-notes <role>`. It prints the nearest `.claude/herdr/<role>.md` above the agent's
folder: where tickets live, the repos, worktree location, risky areas, and anything that can't run side by side.
A missing file means generic behavior. Safety rules stay in the templates, so an agent that skips its notes is
still safe.

Roles that read notes: `lead`, `epic`, `writer` (all four tiers), `reader` (all three), `critique`, `design`,
`research`, `spike`. Most projects only need `lead` (where tickets live and how their status moves, the repos,
what can't run side by side) and `epic` (the ticket format and any extra steps). Notes belong to the project,
never to this kit.

To keep your notes out of a shared repo, put the folder above it. The lookup searches upward, so it covers the
repo and every worktree beside it, and coworkers never see it:

```
~/Documents/GitHub/
  .claude/herdr/lead.md, epic.md     your notes, in no repo
  herdr-kit/
  <monorepo>/<app>/                  finds them two levels up
  <monorepo>-<task>/<app>/           /lead's worktrees find them too
```

## Changes panel for worktrees

Herdr's Changes panel shows the focused pane's folder, which is main for a lead session whose workers run in
worktrees, and for a session that edits a worktree by path. The kit's `changes-worktrees` panel follows the work:

- A button for each worktree the focused agent's workers run in, and each one the session edited files in.
  The most recently edited one is shown by default.
- **Branch** shows everything the branch changed since its base, committed or not; **Uncommitted** shows only
  what isn't committed. A stacked branch (an open pull request onto another branch) is compared with that
  branch; switch to the default branch in the Commits header.
- Changed files as a folder tree, the branch's commits with pushed and local dots, a commit's own change on
  click, and a Push button when commits are local. It never force-pushes, and offers no push on `claude/*`.
- Click a diff line and shift-click another to select lines; Cmd+C copies them.

It needs `herdr-workdir.sh`, a Claude Code hook that records each session's folder and edited worktrees as
labels on its terminal, and `gh` for pull request bases. `install.sh` installs both pieces. Then switch Herdr to
the `main-worktrees` layout (cmd-shift-l). Codex and Antigravity sessions don't report edited worktrees yet.

## Install

1. Install Herdr and `jq`, and make sure `~/.local/bin` is on your PATH.
2. `git clone https://github.com/tstickler/herdr-kit`
3. Run `herdr-kit/install.sh` to install the templates, launchers, and session-scoped entry points.
4. Write your project's notes: `mkdir -p <parent>/.claude/herdr`, then add `lead.md` and `epic.md` there.
5. Check from your app folder: `herdr-notes lead | head -1` should name your notes file.
6. Open a Herdr tab in the repo, start Claude, then run `/lead`.

To update, run `git pull` in `herdr-kit`, then `./install.sh`. It copies in the latest Changes panel (Herdr
doesn't reload a linked mod), migrates old global links, installs the launch integration and worker
resolver, and updates the Codex profiles. Open a new Herdr terminal to pick up the shell integration.

## What's in here

```
claude/
  bin/herdr-claude    Claude session launcher → ~/.local/bin/
  skills/             Lead and Epic entry points loaded by the launcher
  commands/           Helper slash commands loaded by the launcher
  templates/          Claude workers → ~/.config/herdr-core/templates/
  hooks/              Claude session tab naming and working-folder labels
  setup.sh            Claude setup called by the top-level installer
codex/
  bin/herdr-codex     Codex session launcher → ~/.local/bin/
  skills/             Lead, Epic, and helper entry points enabled by the launcher
  templates/          Codex workers → ~/.config/herdr-core/templates/
  setup.sh            Codex setup called by the top-level installer
antigravity/
  templates/          Antigravity workers → ~/.config/herdr-core/templates/
  setup.sh            Antigravity setup called by the top-level installer
herdr/
  mods/               The worktree-aware Changes panel → ~/.config/herdr-app/mods/ (copied)
  layouts/            main-worktrees layout → ~/.config/herdr-app/layouts/ (copied once)
  setup.sh            Herdr app setup called by the top-level installer
shared/
  commands/           Critique, Design, Research, and Spike instructions → ~/.config/herdr-kit/commands/
  workflows/          Lead and Epic instructions and task levels
  bin/                Project notes lookup, worker resolver and Lead self-clear → ~/.local/bin/
  hooks/              Context handoff for workers and Lead
  herdr-settings.json Herdr app defaults
harnesses.json        Worker executables and template mappings
install.sh            Installs the kit
```

Every template sets its own model and effort. If a tier's diffs keep coming back from review, move that kind of
task up a tier. Don't raise the effort instead.
