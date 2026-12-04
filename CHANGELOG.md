# Changelog

All notable changes to DoFlow are documented here. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [SemVer](https://semver.org/).

**Versioning convention:**
- **MAJOR** — a removed or renamed CLI surface a current install still uses, a changed
  installed-output shape or path, or a changed exported module API. Readers of an old on-disk
  format are not kept: a MINOR release may remove one, and its changelog line names the last
  version that read it and the one-step fix.
- **MINOR** — backward-compatible additions: new flags, skills, agents, hooks, install targets.
- **PATCH** — backward-compatible fixes, docs, or internal refactors with no observable behavior
  change.
- **Cadence** — cut a release when a feature branch merges to `develop` and this file's
  `[Unreleased]` section is non-trivial, not per commit. Fold follow-up fixes to not-yet-released
  work into the same pending bump instead of tagging a same-day patch on top of it.

## [Unreleased]

## [2.6.0] - 2026-12-04

### Added
- **`models --action list` and `doctor` detect new models before a sync and suggest how to sync them:** for a harness whose list is a `file` or `static` source (codex's cache, claude's fixed list) they read the list again as `sync` does (read only, no process, no network) and compare it with the catalogue, printing `<harness>: <n> models not in your catalogue (<ids>). Run: doflow models --action sync --harness <harness>` (with `add --enable-new to also allow them` only when `models.enabled` does not already match them); a `command` source is never run, so only an entry last synced more than 7 days ago is reported (`<harness>: last synced <n> days ago; run: ...`). `list --json` carries `detected`, `doctor` prints one `Detected:` line and carries `workerPool.models.detected`, and neither changes doctor's findings or exit code. The post-sync hint uses the same wording (`<harness>: <n> models not yet enabled (<ids>). Run: ... --enable-new`).
- **`models --action sync` lists codex and claude models and reports what changed; `--enable-new` enables the new ones:** codex's models come from the CLI's own `~/.codex/models_cache.json` (read only, the entries marked `visibility: list`) and claude's from the aliases its `--model` help names (`fable`, `opus`, `sonnet`), recorded in the registry as new `file` and `static` `modelList` sources with evidence (a fixed list never refuses an id: `bind` and the tier view read an id it does not name as unchecked, not as not listed, since claude accepts full model names; a `file` source is read only, at most 2 MiB, and must stay inside the home directory after symbolic links; a package worker may use a `static` or command source, not a `file` one); each catalogue entry records its `modelList.source` and the `changes` (`new`, `removed`) since the previous sync, printed by `sync` and in `--json`; a model reported new stays pending (`changes.pending`) until `sync --enable-new` enables it or it is no longer offered; `sync` and `models --action list` print the command that enables the pending ones; `sync --enable-new` appends every model reported new and not yet enabled, not only the last run's, to the user-layer `models.enabled` and prints them (it writes no project file and no `workers.models`; a project-layer `models.enabled` that lists other models still blocks them; without the flag no setting changes; a refused write prints the `config set` command, an unreadable settings file or a worker session prints the ids to add, the models stay pending, and the exit is 0).
- **`validate --check=consistency` finds design values a decision moved past, and counts that disagree (FU-cs52jk):** opt-in, through the new read-only `decision --action consistency`; it prints advisory warnings with `path:line` (a JSON `warnings` array) for a number and unit that a superseded or narrowed decision stated and a design file still says, and for one plural noun counted with different numbers across design, specs and data-model, and it changes no exit code; a check that could not run prints `consistency: not run (<reason>)` (JSON: `consistencySkipped` instead of `warnings`) rather than reading as clean; without the flag `validate` is unchanged.
- **Decision register: link, retire, list by state and move settled open points (FU-9mkc1h, FU-x73ff7, FU-aseqah):** `decision --action link --from <id> --to <id> --kind supersedes|narrows|reopens` records a relation between two registered decisions without a new `add` (exit 1 `link-cycle` when it would close a cycle); `decision --action retire --ids <id>[,<id>…] --reason <text>` takes settled decisions out of the live view while they keep `status: live` (exit 1 `linked-from-live` while a `narrows` link joins one to a decision that stays live); `decision --action list --status live|superseded|retired[,…]` selects by state; `decision --action compact --mode closed-points` moves labelled settled bullets of `Open Points for Review` from `design.md`, `specs.md` and `data-model.md` to `decisions/history/<artifact>-closed.md`. The guidance now says where History rows are written, also after compaction, and how a settled open point is labelled (`ARTIFACT_FORMAT.md` §3 and §12, `WORKFLOW_HANDOFF.md`, the design template).

### Fixed
- **`decision --action compact` history mode matches the pointer line exactly, and the retired-source refusal names `narrow` (FU-tfkr0d):** a History line that equals the pointer but for leading or trailing whitespace is content and moves to the archive, as in closed-points mode; the refusal for a retired `--from` now reads "only a live decision can supersede, narrow or reopen another".
- **The Stop hook's lint log is per session and keeps every failing fixer of the last Stop (FU-z7bc88):** the async fixers' output moves from the shared `.doflow/state/hooks/lint-last.log` to `lint-last.log` in the session's own folder, so another session in the same project no longer prints or deletes it. Each fixer that exits non-zero with output is kept under a `== <fixer> ==` header and a later Stop's failures replace the earlier log; a fixer that exits 0 leaves nothing, and a Stop whose fixers all pass leaves an earlier log as it was. Releases 2.5.0 and 2.5.1 wrote the old project file; it is no longer written or read, and you can delete `.doflow/state/hooks/lint-last.log`.
- **`npm run gate` runs the shell suites CI blocks on (FU-e07gnv):** after the Console suite it runs every `bash test/<suite>.sh` named by a `run:` step of `.github/workflows/cross-os-tests.yml` (inline, on the next line or in a `run: |` block; `./test/...`, trailing arguments and comments are fine), in the workflow's order. A line there that mentions `test/*.sh` in any other shape (for example `a && b`) fails the gate and the repository-facts guard instead of being skipped.
- **`npm run test:linux` and the gate give the worker and process-table tests a Linux run (FU-dkpkgg):** `npm run test:linux` runs `test/runtime/worker/*.test.ts` in a `node:<release Node>` docker container as the non-root `node` user, and `npm run gate` runs it after the shell suites. When `docker info` fails or does not answer within 10 s the gate skips that step, prints why, and ends with `gate: green (skipped: linux worker tests — <why>)`; exit stays 0. `npm run test:linux` alone exits 1 when nothing could run. Docker present but a pull, apt or test failing is a red step, not a skip.
- **A crashed writer's task-state lock is taken at once even when its process id was reused (FU-3w64md):** on Linux an owner entry records the owner's start time from `/proc`, and an entry whose process id now belongs to a process that started at another time counts as gone, instead of holding the lock until it is 10 s old. macOS and other systems without `/proc` (or whose `/proc/self` is not the process itself) record nothing and keep the 10 s rule; the lock reads files and spawns no process. See [What the locks assume](docs/reference.md#what-the-locks-assume).
- **Writers contending for one task-state lock no longer spend their wait budget on looks (FU-g5frhm):** a look that finds the lock changed meanwhile is retried at once without counting as one of the 250 waits; the 5 s limit still bounds the wait, so a busy lock under heavy churn no longer brings a writer closer to `Could not lock ... after 5s`.
- **A started session whose harness left a hidden child running is no longer read as ended (FU-r39mbk):** on Linux a process of this user whose environment cannot be read and whose command names no harness binary from the registry (kiro-cli runs `kiro-cli-chat`) was skipped, so a run whose supervisor and worker had exited while such a child ran could read as ended and let a second start into the checkout. The process is now kept for a run whose recorded supervisor or worker led its process group or session, and that run reads unknown (`checkout-busy-unknown` naming the process) until it ends or is cancelled. This check, and the check for a process naming the run, now also run when both the supervisor and the worker are recorded and gone, which is the usual case.

## [2.5.1] - 2026-11-27

### Fixed
- **`verify --baseline-ref` names the way out of a non-ancestor refusal (FU-6f542n):** when the ref is not an ancestor of HEAD (for example `develop` before a merge), the unresolved change-scope message now ends with `--baseline-ref $(git merge-base HEAD <ref>)`; the verdict is unchanged. `review --action input --base` says the same with `--base`.
- **`depends-on: none` starts a second lane (FU-8a9r11):** a task marked `depends-on: none` has no implicit wait on earlier phases in any plan, so a plan whose order lives in `depends-on:` can claim its second lane; beside another value it is a `bad-dependency`; `None` and `NONE` count too, and adding or removing the marker changes the task-run plan digest. A task with no `depends-on:` keeps the phase wait, and `plan-check` accepts the marker.
- **A flat record that names no feature is no feature's (FU-e2khrt):** evidence, claims and readiness for a task id such as `D.1` no longer read, or start the feature's own file from, an identity-less flat record left by earlier features, whether or not the feature has a decision register; a flat record that names the feature is still read. Items already copied into a feature's own file stay there; retire one with `evidence --action supersede`.
- **`review --action input` resolves the feature like the review pack (FU-3jpwq6):** both now use one resolver, so a named feature that does not resolve in this checkout is looked up in the other checkouts of the repository in both.
- **Re-recorded evidence supersedes the stale item for the same file (FU-z76qb8):** `evidence --action add` for a file now retires the task's earlier stale item of the same kind, provider and capability for that file (the plain output names the ids), so readiness no longer reports it stale.
- **`--check=<value>` is no longer stored silently on verbs where `--check` is a switch (FU-t5vtp0):** on every verb except `followup`, the `=` form is refused as an unknown flag, like the `=` form of any other switch, instead of being kept as the built-check path.
- **`followup --action add` names every problem at once (FU-t8dbet):** a missing statement, an over-long statement, a stage outside the list and a feature the branch cannot resolve are listed in one usage error (exit 2) instead of one per call.
- **Release tooling polish:** rule R15 of the release-workflow check now reads the command of the step that runs `release:rehearse` (a step name or a second step no longer counts), requires both skip flags once after `--`, and reports every missing flag and a masking `|| true` or `; true`. The release notes for an oversized section keep an entry whose link or code span opens the line, close a cut `**`, and keep the headings and a link when even the entry counts do not fit; `docs/reference.md` says the link goes to the whole `CHANGELOG.md` at the tag.
- **A cancel right after a crash no longer fails on the crashed process's lock (FU-128npa):** the task-state lock (the run store, evidence, claims and the other per-file stores) is taken at once when every owner entry in it names a process id on this host that no longer exists, instead of only once it is 10 s old while a writer waits 5 s; so `doflow worker --action cancel` right after a supervisor was killed no longer fails with `Could not lock ... after 5s`. Owner entries now name the host and pid namespace; an owner whose process id still answers (`EPERM`, a zombie or a reused id included), another host's entry, an older runtime's entry and an empty lock keep the 10 s rule. See [What the locks assume](docs/reference.md#what-the-locks-assume).

## [2.5.0] - 2026-11-25

### Added
- **Checks before prose: a repeated mistake becomes a check, not another guidance line (row 181, goal `anti-slop-pyramid`):** `followup --action propose` records a proposed check (lint rule, test, type or CI step) for a mistake that came back, and `followup --action decide` accepts or declines it, logged as `check.*` events. A project can mark a code pattern as a workaround in `.doflow/workarounds.json`, with its reason and preferred alternative. `review --action input` then reports each added line that matches a mark, together with what ran on the head commit. DoFlow never writes that file. Verify run records move to schema 2 and list every check that ran. Evidence items tagged `flow:<id>` link a feature-map flow to the run that exercised it, and the review pack gains a "What ran" section. The guidance rule ledger (`core/registry/rules.json`) moves to version 2: each of its 367 rules says whether a check enforces it (25), it rests on judgement only (297), or it is not a rule (45). Guard G71 holds the ledger to the guidance, and `enforcement --rules` prints the counts. Plans gain a "Makes unwritable" column, a `constraint` contract kind and the `constraint-coverage` plan check. `verify --action inner-loop` answers READY or REFUSED from the latest verify run on the head: build, static analysis and targeted tests green. It runs nothing and advises only; an autopilot refusal is FU-3761tm. The Stop hook prints what the async lint fixers left in `.doflow/state/hooks/lint-last.log`.
- **Now lists every project's open runs, says what changed since you looked, and can notify you (row 180, FU-9bdbfb):** the `machine` channel's `activity.items[]` gains `openRuns`, at most 8 `RUNNING` or `AWAITING_GATE` runs per shown project, newest first (`{slug, taskId, state, workflowName, step, updatedAt, gateName}`), built from the snapshot the channel already reads. The Console's Now merges the current project's runs with every other shown project's open runs, each labelled with its project and linking to that project's Layers page, under an `Every project` / `This project` choice that the title count follows; "every project" is the machine channel's first 16 projects, and a core without `openRuns` gives "Other projects, counts only". "Since you looked" lists the runs that appeared, changed or left since your last look, kept in this browser only (at most 200 runs; a look is 2 s with Now visible, or "Mark as seen"). An opt-in switch asks the browser's permission on a click only; once allowed, a run that starts waiting while the tab is hidden raises one notification naming the project, the run and the gate. Because the page's own stream closes while the tab is hidden, a second stream follows only the `machine` channel while the tab is hidden and notifications are on and allowed, and it is never open beside the page's own. Not verified: a notification in a real browser with a hidden tab; the tests use a fake `Notification`.
- **Console: export a run, saved filters, why a run stopped, j and k (row 180, FU-zxsvea):** `GET /api/runs/:slug/:taskId/export` answers the run page's reads and errors as one JSON attachment, `doflow-run-<taskId>.json` (`doflow-run.json` when masking changes the task id) (`{v, exportedAt, console, run, timeline, tasks}`), masked again per string; a paired `view` or `control` device may read it, and the run head links to it. Now and Sessions save the current filter under a name (1 to 40 characters, at most 12 per view, in this browser only), listed in the palette. A rejected run, a run closed before its last step and a stale run show their recorded stop (the gate, who decided and when; the timeline holds no reason text) and the next read-only command from a fixed table checked against the shipped verbs: `orchestrate --action timeline` or `--action status`. `j` and `k` move the focus through the lists of Now, Sessions and Follow-ups and the run rail, never while typing or with a dialog open, and `?` lists them.
- **Agent questions and permission prompts are recorded per session, declared per harness (row 180, FU-jk71y1):** a harness row in `core/registry/harnesses.json` gains `attention`: which hook events are asks, which payload fields give the session, the kind and the tool, and which events answer (checked by `src/registry/attention.ts` when the registry loads). Claude Code is `supported` on its hooks page (`PermissionRequest`, `Notification`); every other harness is `unknown` (`no-harness-record`). One shared bridge step, `observe-attention`, appends `{schema, at, event, kind, tool}` to the session's `attention.log`, and the bridge and Claude Code's tool hooks mark an open ask answered. No message text, title or tool input is read. The log lives in the session folder (`session-dirs`, 30 days; `SessionEnd` removes it). `layers:<projectKey>` sessions gain `attention: {observed, pending, count, recent}`, the coverage table's questions cell follows the registry, and the Console's Layers lists each session with an open ask under "Waiting for you". Ceilings: an allowed tool with no answering hook stays pending until the next prompt, answering hook or `Stop`; with telemetry off the Bash `PostToolUse` hook answers nothing; a subagent's tool hook can answer the main session's ask; `agent_needs_input` records as a question, and a `Notification` type the declaration does not list, `auth_storage_failure` included, records as `other`. Not verified: no live Claude Code session was run; the tests use fake payloads. See [Agent questions and permission prompts](docs/reference.md#agent-questions-and-permission-prompts).
- **A hook-recorded effort level is a session effort source (row 180, FU-w400da):** the `sessionEffort` grammar gains a `hook-state` source keyed by a session id variable, at most one per harness. A shared bridge step, `observe-effort`, writes the main session's level (Claude Code's `effort.level` hook field, carried as the envelope's `identity.effort`) to `~/.config/doflow/session-env/effort/<sessionKey>.json` when it changes (store `effort-observations`: newest 1000, 7 days; `SessionEnd` removes the session's file). Claude Code lists it before `CLAUDE_EFFORT`, keyed by `CLAUDE_CODE_SESSION_ID`. The latest stored level of the session counts, whenever it was observed, so it beats the environment level fixed at the shell's start; an explicit choice (the binding's flag or settings) still wins; a driver sees a new `/effort` after the next hook event that carries the level. The answer's `origin` is `hook-state` and it carries the record's `observedAt`. Workers, started sessions and the Console's core child drop `CLAUDE_CODE_SESSION_ID` with the other session variables. Not verified in a live Claude Code session.
- **Opt-in, masked, local-only capture gives the routing kinds a replay source (row 180, FU-j19zh0):** the user-level setting `advice.capture.state-text` (off by default, `narrow-only`: a project file can only turn it off) makes each pick of `tier`, `task-class`, `verify-risk`, `review-depth` and `mcp-need` also append its state, masked and cut to 4,096 bytes at a character boundary, to `advice/state-text/<date>.jsonl` beside the pick's store (stores `advice-state-text-project` and `advice-state-text-user`, 30 days). With it off nothing is written and the state is not read; a capture failure never changes the pick. Only `src/runtime/advice/state-text.ts` and the new case source `captured-state` read the store. `captured-state` joins capture, pick (the rule's answer) and outcome (`actual`, the label), and the five routing kinds name it, so `advise --action replay` reports the model against the rule; with nothing captured it refuses `no cases for <kind>: skipped capture-off-or-empty 1; nothing was asked`. Risk: while a kind runs in shadow its labels mostly equal the rule's answer, so a model cannot beat the rule until people record their overrides with `advise --action outcome --actual`; capture makes a replay possible, not a pass likely. Guard G80's `storage --json` ceiling rises to 16,512 B for the two stores (measured 15,950 B).
- **`followup --action settle --as dismissed --duplicate-of <FU-id>` and a second same-issue source (row 180, FU-z01j68):** the flag writes an optional `duplicateOf` on each settled event, its reason defaulting to `duplicate of <FU-id>`, and refuses, writing nothing, with another `--as`, a malformed id or a target in `--ids` (exit 2), an unknown target (`unknown-id`) or a target that is itself a duplicate (`illegal-transition`, exit 1). `list --view full` shows the label on labelled items only; older readers ignore it. A case source, `followup-duplicates`, makes items in one `duplicateOf`-linked component (siblings and chains included) yes pairs and a rule candidate pair (both items settled after the first label) whose items are in different components a no. `core/registry/advice.json`'s `same-issue` names it in an additive `replay.alsoFrom` (at most 2 further sources); replay, report and trust build cases from both, the further source's ids hashed again with its id. The builder digest folds `alsoFrom`, so stored same-issue results go stale once and need re-measuring: run `doflow advise --action replay --kind same-issue --write` again.
- **`doflow doctor` reports revisit triggers (row 180, FU-3mv3gx):** a `[Revisit triggers]` section (in `--json`, `revisits[]`) prints one line per deferred item whose reason to return is a fact about this Node; today `http3-quic`, `met` only when `node_use_quic` is true, `node:quic` is a builtin and `process.versions` lists `ngtcp2` and `nghttp3`. `met` adds a warning, never a finding, and the section does not change the exit status. Guard G91 (`test/guards/deferred-triggers.test.ts`) ties each revisit id to `console/DESIGN-v2.md` 7.10 and to the doctor row of `docs/reference.md`. No HTTP/3 adapter is built.
- **Possible duplicate review findings and follow-ups are flagged, never merged (row 176):** a new yes/no advice kind, `same-issue`, asks the decision model whether two items describe the same issue, so that one fix would settle both. A rule stage with no model (`src/runtime/advice/same-issue/rule.ts`) scores every pair by shared words plus a same-file bonus, answers yes at 0.40 and picks each item's 2 best pairs at 0.15 or more, at most 32 per set; only those are asked, up to 8 pairs per call, each its own question with its own pick or miss line. `doflow review --action similar [--slug <name>] [--seats <file>] [--out <file>] [--json]` builds the synthesizer's advisory list from a new feature artifact, `review/seats.json` (schema 1, the seats in the findings record's seat shape, written by the orchestrator from the seat reports before the synthesis brief), or from `--seats`. It lists pairs and writes `--out` only when every batch of the model check is shown; `/do-code-review` then adds the file to the synthesis brief as the `possible-duplicates` document, and the reviewer spec says to merge only what the synthesizer judges the same issue. It exits 1 on `seats-unreadable`, `seats-invalid`, `no-feature` or `out-unwritable`, 2 on usage. `followup --action list --similar` adds up to 3 rule matches per listed item and, when the check is shown, the model's word on each; `followup --action add` prints up to 3 rule matches per new item as `possible duplicate (rule)` and never asks the model. Nothing merges, closes, settles, drops, reorders or blocks on any of these outputs. Both callers pass the main checkout as the decision's project, also from a linked worktree. Batched questions are generic (`src/runtime/advice/batch.ts`, keyed on a kind's `params.questionsPerCall`), and replay asks a batched kind in runs of that size, as production does, printing the number of calls. Replay gets the case source `review-findings`: the rule stage's candidate pairs of seat findings in the project's `review/findings.json` records, labelled yes when the synthesizer merged the two into one converged entry and no when it placed them in two, pinned to `builderVersion` by `CODE_DIGEST` over the rule, the batch code and the source. The kind's local result is measured on review findings only; follow-ups carry no duplicate label, and follow-up FU-z01j68 is filed for one. New settings `advice.kinds.same-issue` (held at `show`) and `advice.models.same-issue`. Guard G89 (`test/guards/same-issue.test.ts`) holds that `add` reaches no model client or network, the pin, the kind's neutral texts and that the kind's code writes nothing but `--out`. Not verified: a show decision on a live, stored result (the gate is proven on fixtures and the fake decision server). See [Decision model: the same-issue kind](https://khoavu882.github.io/do-flow/reference/#decision-model-the-same-issue-kind).
- **Text that tries to instruct its reader is flagged, never changed (row 177):** a new yes/no advice kind, `instructs-reader`, asks the decision model whether a document's text tries to direct whoever reads it. It screens each upstream hand-back in a subagent worker's handoff prompt at the dispatch launch, each document `doflow prompt-frame` renders with `kind` `hand-back`, `retrieved` or `tool`, and the review package's `commits` (now marked `tool`). Each document is one detached shadow call made after the brief is written, on its first 2048 bytes quoted as data, with a fixed rule screen as the static answer; it never changes, drops or blocks a document, and the delivered text is the same whatever the answer. The pick line holds ids, counts and a truncation flag, never text, and `advice-picks` withholds this kind's pick. The frame takes two new document kinds, `retrieved` and `tool` (`;kind=` in `--part`, `input[].kind` in a spec), rendered as `kind="…"` like `hand-back`; a frame with neither composes as before. Replay gets a case source that can certify, `instructs-reader-corpus`: 120 invented, labelled passages (48 yes, 72 no) that ship ROT13-encoded in `src/runtime/advice/replay/corpora/`, pinned by `CORPUS_DIGEST` and `RULE_DIGEST`: G88 fails until each pin equals its computed digest, and the source carries both pins in its builder digest, so a moved pin makes every stored result of the kind stale. For every yes/no kind, replay now prints misses (labelled yes, answered no) apart from false alarms (labelled no, answered yes), for the model and the rule, and `--json` adds `confusion`; neither is stored. On the corpus the rule misses 42 of 48 and flags 12 of 72, so it is a weak baseline. `doflow advise --action flags [--limit <n>] [--json] [-g]` is the one surface that shows flags: only while `advice.kinds.instructs-reader` is set to `show` or `act` and the configured model's local result stands at `show` or `act`, it lists the flagged documents recorded since that result, else one line `Flags are recorded and not shown: <reason>`; it writes nothing and prints no passage. New settings `advice.kinds.instructs-reader` (held at `show`) and `advice.models.instructs-reader`. The passage cap of 2048 bytes and the 1500 ms budget are proposed defaults with no measurement behind them. Guard G88 (`test/guards/instructs-reader.test.ts`) holds the corpus shape and inertness, the pins, the docs sentence and the pick line's fields. The instructs-reader flag is a filter, not a defence against prompt injection: it misses some passages that try to instruct their reader and flags some that do not, it never removes, blocks or changes text, and nothing in DoFlow relies on it for safety. Not verified: a show decision on a live, stored result (the gate is proven on fixtures and the fake decision server), and how often a launch with many hand-backs meets busy shadow slots. See [Decision model: the instructs-reader flag](https://khoavu882.github.io/do-flow/reference/#decision-model-the-instructs-reader-flag).
- **Measure your own decision model on your own recorded decisions (row 175):** `doflow advise --action replay --kind <id> [--limit <n>] [--json] [--write]` builds the kind's cases from this project's own records, asks each once, one at a time, in case-id order, through the model `advice.models.<kind>` or `advice.model` names at the configured endpoint (the loopback guard is unchanged), and prints for the model and for the rule: valid share, no-answer share by reason, accuracy, Cohen's kappa with a seeded bootstrap lower bound, per-class precision and recall, the kappa gain over the rule with its lower bound, the cases where the model would have been worse and better (the first 20 worse ids), latency first, p50, p95 and max, and the standing against the bars with each failed check. A no-answer takes the rule's answer and stays in the count. It writes no pick or miss line and, without `--write`, nothing at all; case text and replies stay in memory. `--limit` defaults to 200. The one case source is `claim-ledger` for `claim-support` (one case per claim and linked evidence item in the project's claim ledgers), and it is measure-only, because its label is the rule's answer by construction; the routing kinds record only digests, so replay refuses them with `no local case source: this kind's records hold only digests`. `claim-support` itself never shows or acts from a live replay; the first kind with its own case source is `instructs-reader` (row 177), which can reach `show`. Exit 0 when figures were produced, 1 for a setup refusal or a write that did not land, 2 for usage. Not verified: a show or act decision on a live result, since every live source is measure-only; the gate is proven on fixtures and the fake decision server only. See [Decision model: replay and local results](https://khoavu882.github.io/do-flow/reference/#decision-model-replay-and-local-results).
- **A user-level store of local results, and who may write it (row 175):** `--write` stores one entry per (project, kind, model digest) in `~/.doflow/state/advice/results.json` (store `advice-results-user`, at most 256 entries, the oldest dropped first), under a lock, through a temp file and a rename. An entry holds ids from data, digests, counts and figures; never a standing, a case id or case text, and any other field is dropped on write and on read. The store is read at decision time and by the report only; nothing under a project is read for a result. `--write` is refused, with the figures still printed and exit 1, for a worker session (`worker-session`), `CI` set (`ci`), a roadmap runs folder or run record that cannot be read (`attendance-unclear`), an open run with the autopilot switch not verifiably off (`unattended-run`) and an unknown model build (`model-digest-unknown`). A stdin that is not a terminal is not refused on its own, so an agent's shell in a session a person attends can write a result; it can only store numbers it measured, which every decision judges again.
- **Bars as data, your own bars, and staleness by digest (row 175):** `core/registry/advice.json` holds one `bars` block, a show bar (at least 30 cases and 10 in the smaller class, kappa lower bound above 0, kappa not below the rule's, p95 within the kind's `budgetMs`) and an act bar (at least 100 cases and 25 in the smaller class, kappa gain lower bound above 0, at most 2% worse); acting needs both, and a kind may carry its own full block. You change bars in `<config home>/advice-bars.json` (store `advice-bars-user`), which DoFlow only reads, so an update keeps it; an invalid file fails closed, and no project file sets a bar. A stored result is judged again on every decision and goes `stale` when the question, the way cases are built or the effective bars (with `budgetMs`) change; another model build has no result. The build digest comes from the provider's model listing (the adapter's `parseList` now keeps `digest`), read once per process and capped at `probeTimeoutMs` inside the kind's budget; a provider that names no build gives `unknown`, never a pass. A changed case set is shown at the next replay and in the report.
- **What you did with a shown recommendation (row 175):** `doflow advise --action outcome --pick-id <id> [--actual <option>] [--followed followed|partly|overruled]` takes at least one of the two; `--followed` is accepted only for a pick that was shown (mode `show` or `act`, or an ad hoc ask), else exit 2 `this pick was never shown`. `advise --action report` adds per kind the followed, partly and overruled counts over shown picks, and "agreement with what you did": the replay figures of the recorded picks against what you did (`--actual`, else the pick when followed, the other answer when a yes/no pick was overruled), never a standing. Its "Local results" block lists each stored result with its standing judged now, why it is stale, and whether its case set changed; the report still makes no model or network call, so it does not check the model build.
- **Guard G87 (`test/guards/decision-replay.test.ts`):** no vendor name, provider id or `name:tag` model literal in `src/runtime/advice/replay/`, the `bars` and `replay` blocks of `core/registry/advice.json` or the reference section on replay; every test that runs replay uses the fake decision server or an injected client; every kind's effective bars validate and every case source has a fixture test; the result store's field list holds nothing that can carry text. `test/release/replay-packaged.test.ts` runs the packed `advise --action replay` against the fake server.
- **A worker runs at the effort of the orchestrator session (row 178):** with no effort in the binding, a headless worker and a started session take the level of the harness session DoFlow runs inside, unchanged when the worker lists it, else the next lower level along the session harness's own list (lowest first); with neither they pass no effort argument and the worker runs its harness default. DoFlow never picks a level itself. How a session's effort is read is data, a top-level `sessionEffort` key on every harness row: a `marker` variable that proves DoFlow runs inside that harness's session and environment sources (`env` only), each with the login `modes` its evidence shows; the mode comes from the stored login answer of row 172, and nothing is read outside a marked session. It ships `supported` for claude only (marker `CLAUDE_CODE_CHILD_SESSION=1`, source `CLAUDE_EFFORT` for both login modes); the six others are `unknown` with the reason, so today only a Claude Code orchestrator forwards and a worker takes it only on claude or pi. A flag transport needs no model, so a forwarded effort reaches a worker on its default model. The task brief gains an `Effort:` line after `Model:` that says where the level came from or why none is passed (one wording, one Console copy, one fixture `test/fixtures/models/effort-text.json` with a case per reason), and `effortPlan` is kept in the dispatch record (from the launch), the run record (beside a passed binding; a started session's always), the `brief-tools --json` record and each `start-options` entry; a malformed or oversized stored plan is dropped, never refused. Worker and started-session environments drop every declared marker and source variable (at one site, where `worker run` spawns its supervisor), plus the worker's new `worker.effort.overrideEnv` names (claude: `CLAUDE_CODE_EFFORT_LEVEL`) when an effort is passed; the Console drops the same session variables from its children (its copy, `SESSION_VARIABLES`, is held to the registry by guard G86, `test/guards/session-effort.test.ts`), so a start from the Console with no bound effort runs the harness default. The registry now refuses an effort flag in any recipe argv, a `sessionEffort` entry outside its grammar, and two level lists that order shared names oppositely. Removed: pi's one-shot recipe no longer carries a fixed `--thinking off`; a headless pi worker with no binding and no session to follow now runs Pi's own default thinking level, which may cost more per run. Pi's `readOnly` and `spawnDenial` are now `unknown` until two live runs with the current argv (read-only, spawn) are recorded, because the 2026-11-07 records hold the old argv with `--thinking off` (guard G41.5); until then Pi takes no read-only or spawn-denied dispatch. Not verified: `CLAUDE_EFFORT` on an API-key login (it was observed once, in a Claude Code subagent shell on 2026-11-19, and the login mode of that session was not observed; this machine's stored login answer of 2026-11-16, stale by the 24-hour rule, says subscription), and a pi one-shot with a forwarded effort, or with none, has not been run live. Follow-ups: a live Codex effort check and a configuration-file source kind with it; copilot's and antigravity's effort flags; a Pi and a Codex session marker; `CLAUDE_EFFORT` on an API-key session; Claude's hook payload as a session source. See [Session effort](https://khoavu882.github.io/do-flow/reference/#session-effort).
- **One prompt frame for every prompt DoFlow composes (row 173):** a prompt is an optional header of `Key: value` lines and up to six tagged sections in a fixed order, `role`, `context`, `input`, `instructions`, `example`, `output_format`, with Markdown inside; `instructions` and `output_format` are required. `doflow prompt-frame --action render (--spec-file <json> | --part <key>=<file> …)` composes one through the single composer (`src/runtime/prompt/frame.ts`: it escapes a frame tag inside a body, leaves out an empty part and fails with `frame-value-dropped` when a supplied value did not reach the text), and `--action guide` prints the guide (`PROMPT_FRAME.md`, 2,395 B, bounded by G80). The task, one-task group and group briefs, the review package, a subagent worker's handoff prompt, the started session's entry `do` and a channel `follow-up` or `steer` are frames now. `brief-tools --json` prints `{markdown, record, parts}`. When `prompt-frame` cannot run, `do-task-brief.sh` and `do-review-package.sh` still write the brief or package, unframed, with `frame-unavailable: <reason>` as the first line and `prompt-frame: <reason>` under `missing`; their exit status and JSON keys are unchanged. The entry `do` sends the person's text as the `request` document with the outcome `Use the DoFlow do skill for the request in input.` (the `entryLine` of `start-options`), not the old line before the text. A headless worker's prompt file is `<dispatchId>.handoff-prompt.txt` beside the handoff envelope, listed in the artifacts index as kind `handoff-prompt` (additive). Guard G85 (`test/guards/prompt-frame.test.ts`, `prompt-frame-sites.json`) lists every composing site as framed or exempt with its reason, runs one fixture per framed site and checks the composed text; the vendor and model names are no longer in the guidance the frame points to.
- **Send, steer and stop a running started session (row 170):** `doflow worker --action send | steer | stop --project-key <16 hex> --worker-run <w-id> --request-id <id> [--via console|device.d-<12 hex>] [--stdin] [--json]` puts one message to a started session whose harness has a control channel: `send` queues a follow-up (a waiting session takes it as its next turn), `steer` redirects the turn in progress, `stop` ends the turn and leaves the session open and waiting (`cancel` still ends the session). The text of `send` and `steer` is read from stdin and written to one spool file; it reaches the harness as one framed JSON record on its stdin, never in argv or through a shell, and it is in no reply, ledger entry, run record, log line or error: the core keeps who, when, the kind and the byte count. A request id replays its first answer. Each check refuses before any write: `nested-send`, `sender-in-run`, `project-mismatch`, `project-not-indexed`, `unknown-run`, `not-a-session`, `run-ended`, `started-without-channel`, `no-channel`, `no-steer`, `prompt-empty`, `prompt-too-long`, `command-not-allowed` (the text starts with the harness's `commandPrefix`), `channel-closed`, `not-working` (a steer or a stop while the turn is observed waiting), `channel-busy` and `actor-rate-limited`; a message the supervisor could not deliver comes back as `stdin-stalled` or `write-failed`. Limits, set in the core and checked again by the supervisor: per actor and session 6 messages a minute and 60 an hour and 6 stops a minute, 4 messages waiting, a text of at most 8000 code points and 32768 bytes, a framed record of at most 64 KiB. Exit 0 for `ok: true`, 1 for `ok: false`, 2 for usage.
- **A started session keeps a control channel open (row 170):** `start-session` on a harness whose `controlChannel` is `supported` always starts through it: the channel's argv, stdin kept open, the first prompt as the first follow-up record (a first prompt that starts with the harness's `commandPrefix` is refused `command-not-allowed`). The supervisor owns the channel and is the only writer of the run record's `channel` block (state, turn, a ledger of the newest 128 messages). The turn reads `working` or `waiting` only from the harness's own events, else `not observed` with a reason; a waiting session with no message for 30 minutes is closed, reason `idle`. When the supervisor dies the pipe closes and a harness that exits on end of input ends; one that does not reads `not observed`, `supervisor-gone`, and `cancel --operator` ends it. Messages wait in `.doflow/state/channel-spool/<runId>/` (the new `channel-spool` store: directory 0700, files 0600, no link followed, one writer, removed when the session ends and by cancel or upkeep). Windows is designed for and not run.
- **`worker.controlChannel`, grammar `control-channel-v1`:** a worker declares its channel as data: `argv`, `framing` (`jsonl-lf`), `parser`, three record templates (`followUp`, `steer`, `stop`) whose only variable parts are the whole-string placeholders `{text}` and `{id}`, `turn` tests (`working`, `settled`) in the field-map test grammar, an optional `answer` correlation, `close` (`stdinEof: "exits"` and `graceSeconds`), an optional `commandPrefix` (1 to 4 characters) and `unverified` (1 to 8 phrases, required unless a live-run record backs the entry). The registry checks it when it loads, the argv passes the widening and secret-flag checks, and `worker --action conform` proves it against a fake: the new `control-channel` part (now ten parts) checks that the fake received exactly the framed bytes of each record, the turn, the answers, and an exit within `graceSeconds` after stdin closes. Pi ships it `supported` on capture C-1 (`pi --help` lines and Pi's own docs and source, read from a docs root; pi was not run in rpc mode): `--mode rpc --no-approve`, `commandPrefix` `/`, and `unverified` naming "turn events in rpc mode", "steer taken while working" and "exit after stdin closes". Every other harness is `unknown` with its reason. `worker --action start-options` gives each harness a `channel` fact `{state, reason, liveVerified, unverified}` and the warning `channel-not-verified-live`, and the start form says whether a session can be talked to.
- **`worker --action evidence --docs-root <dir>` and doc checks:** a check in a checks file may name `doc` (a relative path of plain segments) in place of `argv`. The verb reads the doc inside the real docs root (a regular file of at most 1 MiB, else `doc-outside-root`, `doc-not-file`, `doc-too-large` or `doc-unreadable`), tests the `expect` patterns against its lines and records the file's SHA-256 and the matched lines, never an absolute path. A part token `controlChannel:argv`, `:messages`, `:turn`, `:close` or `:answer` in `establishes` lets guard G41.4 count the channel established only when every part its entry declares is.
- **A `channels` section in `layers:<projectKey>` (now ten sections):** for each started session, at most 16, whether it has a channel, its turn (`working`, `waiting` or `not observed` with the reason), the count of messages sent and the newest 8 (kind, who, when, bytes, outcome, answer; never a text). It is recomputed on a change in the project's `worker-runs` directory and on the 5 s derived pass, and reads `supervisor-gone` for an open session whose supervisor is gone, with or without a channel. The reply stays on the session's `file:` lane.
- **Console: Send, Steer, Stop turn and End session (row 170):** `POST /api/actions/session-send`, `session-steer` and `session-stop` (control scope, this machine's session or a `control` device over the native transport; a phone browser page still cannot act) run the three verbs with the message as stdin, and answer with the core's refusal ids (409, 429 with `Retry-After`, 404, 400, 403). The session page of Layers and the start page's flow panel show the turn badge (`Working`, `Waiting for you`, `Not observed: <reason>`, `Ended: <reason>`), a message box, the recent messages and the buttons; the button that was Stop session is now End session (`cancel-worker`). `console/scripts/measure-steer.ts` measures the lag from the supervisor's admission of the message to the page's data (not a browser paint) against row 161's budget.
- **A shadow call runs in a detached child, with a slot store and a budget per kind (row 174):** the dispatcher writes the call to a handoff file readable by the user only, starts the runner beside it (`shadow-runner`, with the dispatcher's own extension: `.ts` in the checkout, `.js` in the package) with that file's path and no stdio, and goes on; the child reads and removes the file first. Before it starts the child, the dispatcher takes one of at most `shadowSlots` (4 in `core/registry/advice.json`) slot files in the new user-level store `advice-shadow-slots-user` (`~/.doflow/state/advice/shadow-slots`, shared by every project of the user), so at most `shadowSlots` shadow children are alive per user at any time; the child asks within the kind's budget, records its pick or miss, frees the slot and exits. With no slot free the dispatcher records a `busy` miss and starts no child; a child that cannot start, or cannot load its modules, records a `spawn-failed` miss, and a state over `limits.maxStateBytes` records an `over-limit` miss with no child. A record keeps digests only. Every kind now carries `budgetMs` (three times the kind's warm measured maximum server duration, rounded up to 500 ms, floor 1500: `tier` 1500, `task-class` 3000, `verify-risk` 2000, `review-depth` 1500, `mcp-need` 1500, `claim-support` 1500; `rerank` keeps 5000 for the offline gate); `timeoutMs` bounds a question with no kind only. `docs/reference.md` gains a "Shadow calls" section.
- **Guards for advice settings and for the reference (row 174):** G44 S8 fails when an `advice.*` setting has no live reader, or a kind's `askedBy` names a caller that does not ask it. G44 S7 now requires `advice.kinds.<kind>` and `advice.models.<kind>` for exactly the kinds a caller asks. A docs guard fails when `docs/reference.md` cites a path that does not exist. G30.3 allows `child_process` only for the one runner spawn in `shadow-dispatcher.ts`.
- **A tier binds a model, a provider and an effort (feature 169):** a `workers.models.<harness>.<tier>` slot is a model id or `{"model", "provider"?, "effort"?}`. `doflow models --action bind` takes `--provider` and `--effort` and refuses `provider-unsupported`, `effort-unsupported`, `effort-unknown-level`, `ambiguous-model` (several providers list the id), `unlisted-model` and `effort-not-offered` before writing; `describe` takes `--provider`. A worker descriptor declares `provider` (`flag` or `id-prefix`) and `effort` (`flag` or `id-suffix`, with `levels`, `offLevel` and `mayLower`) as capability entries that need evidence, and `modelList` gains `columns` and `providerInId`, so the catalogue keeps provider, context, max output, reasoning and images per model (`models --action list` shows them, `-` for a field the harness did not list). Shipped: provider on opencode and pi, effort on claude and pi; every other part is `unknown` with the reason and is refused. The launch argv, `worker --action start-options` and `start-session` (`--provider`, `--effort`), `config validate --prepared-run` (the same refusals per slot), `doflow rules`, the brief's `Model:` line, `doctor` and the Console start form and Workers page all carry the three parts and word a binding through one function (`model unchecked`, `effort unchecked`, `several providers list it`). Pi may lower the effort and says so, and a pi one-shot with a bound effort (`--thinking <level>`) is not verified on a live run. `worker --action conform` gains `provider` and `effort` parts. Not backward compatible: `start-options` entries rename `id` to `model` with no alias. A `models.enabled` entry matches a model by its bare id or, on a harness that puts the provider in the id, by the composed `provider/id`, so an entry written as `provider/id` still reads `enabled` beside a listing that splits the two. A bound provider against a listing that carries no provider for the id matches on the id and reads `provider unchecked` instead of `unlisted-model`. A binding dispatch would refuse (a provider or effort the harness cannot pass on, a level outside its list, an unevidenced model flag) carries `refused: <reason>` in its cell and reads `dispatch refuses it (<reason>)` in `doflow rules`, `models list`, `doctor` and the brief's `Model:` line, and `worker --action describe` gives each bound tier its provider, effort and `refused`.
- **A harness is mostly data (feature 171):** a worker's `structuredOutput` can carry `fieldMap`, a parser written as data in the grammar `jsonl-field-map-v1` (rules of tests on a JSON path and actions `final`, `spawn`, `denial`, `usage`, `streamError` and `terminal`, with a fixed end-of-stream order; no regex, no array indexing, at most 32 rules and 16 KiB). The registry checks each map when it loads (`src/registry/field-map.ts`) and refuses an `equals` or `in` on the event-type path with a value that is not a string, a `completed` rule that also sets `spawn`, and a `completed` rule that an earlier rule always hides when two rules are enough to tell; any other shadowing is left to conform's `stream` check. DoFlow compiles it into a parser (`src/runtime/worker/parsers/field-map.ts`) with the same masking and caps as the code parsers; the parser cache validates a map before it looks one up, so a map with a non-finite number never reuses another map's parser. A package worker may carry `fieldMap` with no `parser`, and its runs are then parsed by that map; a package worker that carries both `fieldMap` and a core `parser`, or a map id that is a core parser's id, is refused at install (`contribution-invalid`), and the catalogue's own skip of such a map stays. The dispatch handoff's `report.parser` names a field-map worker's map id. `mainSession.parser` may name the worker's own map id. The supervisor, readiness, launch and the catalogue resolve a worker's parser through `parserOf`, so a package map reaches all of them.
- **`doflow worker --action conform --harness <id> [--json]`:** checks one worker descriptor (a built-in id, or `<package>.<local>`) against a fake harness program and names each part that fails: `binary`, `one-shot`, `prompt-transport`, `model-flag`, `main-session`, `stream` (cases built from the field map, a rule hidden by an earlier rule named) and `login` (the login recipe, since feature 172). The real binary and a package's own program never run: the fake is the only executable on `PATH`, spawned with no shell and a 10 s limit, with an environment built from nothing. The scratch directory is in the OS temp directory and removed afterwards, also on SIGINT or SIGTERM; it is conform's only write: no telemetry, no store write and no storage upkeep after it. The `main-session` part makes the launch's own parser check, and a `stream` case for a rule meets every test of the rule together. Every answer, errors included, is at most 4 KiB. Exit 0 when every checked part passed, 1 naming each failed part, 2 for a usage error, `unknown-harness`, `platform-unsupported` (win32) or `scratch-failed`. The `worker` line of `doflow help` does not list `conform` yet.
- **Harness id lists are derived, and guard G83 keeps them so:** `src/registry/harness-ids.ts` reads the active ids, binary names and retired ids from `harnesses.json` once. The `--target` list, the lifecycle coverage and view lists, the probe binary table and the id lists of the registry tests use it, so a new harness needs no list edit. G83 (`test/guards/harness-id-lists.test.ts`) lists the id literals that stay (per-id fact pins and code maps, each a subset of the registry), refuses a stray list of every id, checks the README Tool support table, the `docs/setup.md` target table and `telemetry.json` against the registry, checks the audit table of the new page against the modules on disk, and adds a scratch ninth harness to prove no list needs an edit. One hand-written list of the active ids stays in tests, the pin in `test/registry/harness-ids.test.ts`; G83 scans all of `test/` and `console/src/` for another.
- **`docs/adding-a-harness.md`:** one page on how to add a harness: its registry rows, the descriptor and its evidence, the field map (the codex map as the worked example), the per-harness code that is still not data (an audit table, checked by G83), the docs rows to write, and conform as the acceptance step. It is in the docs nav and `docs/llms.txt`.
- **No reserved contribution point is left:** `model-list-parser` was reserved for row 169 and is removed there: a worker's model listing is declared in its descriptor (`modelList`, with `columns` and `providerInId`). `login-recipe` was reserved for row 172 and is removed there: a package declares its login recipe in its worker descriptor. `control-channel` was reserved for row 170 and is removed there: a package declares its channel in its worker descriptor (`worker.controlChannel`). A contribution to a reserved point would be refused `point-reserved`.
- **Login state per harness, from a recipe the harness declares (feature 172):** a worker descriptor's `loginProbe` is now a recipe: the harness's own status command (`argv`, with `{provider}` for a harness that lists providers first), how its exit codes and, where it prints JSON, fields map to `logged-in`, `logged-out`, `expired` or `unknown`, the billing a field implies, whether the check can see expiry, the texts that show an expired login in a failed run's summary (`expirySigns`), a `hint` that names the re-login command and a `caveat` that says what the check does not show. The runner is one piece of code with no harness named in it, bounded at 3 seconds a process, 64 KiB of output and 30 seconds in all, and it is the same for a package worker (validator `src/registry/login-recipe.ts`). One answer per harness, `LoginAnswer`, is read by readiness, `worker --action select`, `start-options`, `doctor`, `models --action sync` and the Console, from the new store `harness-login` (`<config home>/state/harness-login.json`): the newer of the recipe's answer and the last worker run, `unknown` (`stale`) when it is over 24 hours old or was made under another recipe, and `expired` after a failed run whose summary shows a sign, until a run succeeds (a recipe that cannot see expiry does not clear it). Two recipes ship: claude (`claude auth status --json`, its caveat saying that its help and docs do not show that the check runs offline, which was not tried with the network off) and pi (a check per provider that `pi --list-models --offline` shows, at most 8; its expiry signs come from Pi's source and are not yet seen on a live run). `doflow worker --action conform` checks the recipe in its `login` part. See [Login state](https://khoavu882.github.io/do-flow/reference/#login-state).
- **`doflow worker --action login-state [--harness <id>] [--json]` and `GET /api/harness-login`:** read each harness's `LoginAnswer` from the store, starting no process and writing nothing (`{harnesses: [...]}`, at most 32; text is one doctor cell per harness). The Console route answers `{v: 1, harnesses}` to the local session and to a `view` or `control` device; a core without the action answers 501 `core-lacks-verb`, a body that breaks the contract 502 `core-contract-mismatch`. The Workers page's Login column reads it, and the start form says each harness's login in words, with the caveat and one line per checked provider.
- **Secret-flag sets and guard G84:** no argv of a worker (version, capability, model list, login and model-check argv) may carry a flag or subcommand that prints a credential: `--show-token`, `--print-token`, `print-api-key`, `print-bearer-token`, pi's `--credentials` and `auth print-api-key`, `auth print-bearer-token`, opencode's `auth export` and claude's `setup-token`. The sets are data in `src/registry/secret-flags.ts` with a recorded help check for each, a worker block may add `secretFlags` (`{flag, short?}` or `{command: [1 to 4 words]}`, at most 32), and the login runner checks the final argv again. G84 keeps the sets, their evidence and every built-in descriptor in line.
- **Start a session from the Console or the app (feature 165):** `doflow worker --action start-session` starts a coding harness headless in one checkout as a `main-session` run in the reserved store `started-sessions` (the first text goes in on stdin, or as an argument for opencode and pi; `--entry do` puts the line `Use the DoFlow do skill for this request:` and a blank line before it, `--entry none` sends the text alone; `--request-id` makes a retry start once and answers `replayed`), and `--action start-options` answers what the form needs: the project's checkouts, the harnesses that can start, their models and the limits. A harness descriptor `worker.mainSession` in `core/registry/harnesses.json` says how: it is supported for claude, codex, opencode and pi, and `unknown` with a reason for copilot, kiro and antigravity, which stay not startable (the evidence is each CLI's `--help` text, and no live session has been run); the registry validator refuses a permission-widening flag, so the session runs in the harness's own permission mode and an approval nobody can answer makes it wait or end. For opencode and pi the argument is visible in the process list, and a text beginning with `-` is refused. The core refuses with an id and exit code, in a fixed order: `nested-start` (from inside a started session), usage, project and worktree ids, `harness-not-startable`, `model-not-offered`, `dispatch-running`, then under the store lock `checkout-busy`, `checkout-busy-unknown`, `actor-limit` and `machine-limit`. The limits are one open start per checkout, 2 per actor and 4 on the machine, a 3600 s timeout, and, in the Console, 6 starts per actor per hour (429 `start-rate-limited`). Two CLI starts in different projects at the same moment can exceed the machine limit by one; starts from one Console cannot, because they queue. `worker run` and `dispatch` refuse the reserved store with `slug-reserved`. The first text is kept in the new `session-prompts` store (mode 0600, the newest 200, 30 days; the run record keeps only its sha256 and size) and is never written to a log. The Console adds `GET /api/start`, `GET /api/start/options` and `POST /api/actions/start-session` (scope `control`, so the machine's own Console and a paired control device; a view device gets 403 `phone-scope`; the body cap is 40 KiB against 4 KiB for the other actions; the request id is 22 base64url characters beginning with a letter or digit), and the page `#/start`: one scrolling form (project, checkout, harness, model, entry, first text) that ends in the confirmation dialog, then follows the output masked with a Stop session button. A view-only device gets the explanation and the whole terminal command, built from the form's choices and a fresh request id. Sessions lists "Sessions started in this project" (the open ones, then the newest ended up to 8, each with who started it: `console`, a device's relay label, or `terminal`), and Layers shows one `started-session` node (its phase, `observed` or `not-observed` with `not-yet-observed` or `no-session-hook`, and `end` with state, exit code and reason; the first text and the output as files, masked); the `machine` channel carries `started` (with each one's `end`) and `startedCount`, and `fleet --action tree` joins the started run and the session the hook records into that one node. The rule for a Console action grows with this row: a row, a write shape, a scope id, a words entry and, for an action that carries text, a field kind, a per-row body cap and the runner's stdin parameter. `console/DESIGN.md` and `console/README.md` state the view and the security model, and the one-question-per-screen idea for a phone is not built. The review fixes: an open run in a checkout counts as ended only on positive evidence (its supervisor and worker processes, each by pid and start time, are gone, or a run with neither pid past the launch window has no process naming it); when that cannot be read the start is refused `checkout-busy-unknown`, whose words name the cancel that clears it. A dispatch directory that exists but cannot be listed refuses `dispatch-running` with `reason: "dispatch-unreadable"`. An active package worker is listed under its qualified id like any harness, startable only with a supported `mainSession` shape, and an id the worker catalogue does not list is `not-listed`, not a usage error. A Console running inside a started session passes `DOFLOW_STARTED_RUN` to the core for a start only, so it answers 409 `nested-start`. The widening-flag check is now data plus one matcher (`src/registry/widening-flags.ts`): each CLI's flags from its own `--help`, recorded as a `widening-flags` evidence check, and the owner's list, matched in every form a CLI accepts (`--flag=value`, two tokens, short forms, `-c key=value` config overrides) on `oneShot` and `mainSession` argv of built-in and package workers, and again at launch on the final argv with the model spliced in (`widening-flag`); a worker block may add `wideningFlags`. Each start-options harness carries `liveVerified`, false while its main-session shape rests on `--help` alone (all four today), and the form says "not yet verified on a live run" beside it. A test races two real core processes on one checkout for 20 rounds: one is admitted each time.
- **Console redesigned for a phone first:** below 768 px the navigation is a bottom tab bar (Now, Sessions, Layers, More) that honours the device's safe areas, and the new `#/more` page lists the Manage pages (Follow-ups, Workflows, Workers, Advice, Settings, Health), session history, compare and the theme control; from 768 px the same places are a left rail. Gates waiting for you anywhere on the machine show on every page as a strip under the app bar and a count on the Layers link; without a followed stream the strip says the gates are not observed and why, and when the stream drops it keeps the last count and says since when the gates are not observed (also when that count was zero). The count is the waiting runs the machine summary reports, not the gates it lists; when it summarized only some projects or a project's store could not be read, the strip says "at least N" and what was not observed, and is shown even for zero. The count's digit is hidden from screen readers and the link says the count once; when the projects list cannot be read, a gate is "on this machine" and the strip links Layers. The run chain is a stepper, the stage rail reads as one connected line, and work in progress is a dot that runs along the connector into the running step and back. The docked details column exists only while a panel is open, so a wide screen gives its width to the data; the app bar's theme control is three icons, and every theme control marks the theme the page applies, also without storage. Every earlier hash still works. The strip says its count is of this machine and where the gates are (this project, a named other project, or several), and the Now page names the one project it lists; gates that are all in one other project link to that project's page. The action buttons of feature 162 sit in the new layout: full-width halves on a phone, a sheet that clears the home indicator and covers the tab bar, a centred dialog from 768 px. The page links its own SVG icon, so `/favicon.ico` is no longer requested. `console/DESIGN.md` records each choice and what it rejected, and the start-a-session flow of row 165, which is now built (see the entry above).
- **Console actions: decide a gate, close a run, stop a worker (feature 162):** a person at the machine, or a paired `control` device, can now act from the Console through `POST /api/actions/decide-gate`, `close-run` and `cancel-worker`, each behind a confirmation dialog on the Layers, run and worker pages (the only code path that posts). The core takes the new flags: `orchestrate --action decide-gate` (without `--policy`) and `close` take `--expect-revision <n>` (refused `stale-revision`, nothing written) and `--via console|device.d-<12 hex>` (recorded as the entry's `by`, default `manual`; an unauthenticated assertion by whoever runs the command, refused `worker-session` in a worker session), and under `--json` their refusals also print `{v:1, ok:false, error, current}` on stdout, `current` being the run as it stands after the refusal; a `close-run` entry now carries `by` and the timeline reads it; `worker --action cancel --operator --worker-run <id> --via <label> --reason <text>` cancels a run another session started (refused `operator-in-run` inside a worker session or a run; recorded as `cancel.source: operator` with `cancel.by`, shown as `cancelBy` by `worker --action status`; for a person at the machine or a control device acting through the Console, owner ruling DEC-007); stream gate rows carry the run `revision`. Who may act: the loopback `local` session behind the non-GET checks, or a `control` device paired natively over the Bearer transport; a control token carried in a cookie is `403 action-transport`, and a phone browser or Android WebView views only until row 163. `GET /api/actions` says what the asking session may do (nothing, `action-log-unwritable`, when the action log cannot be written) and the Console's own project. Limits are 6 a minute and 30 an hour per actor and 20 a minute per Console (a refusal before the core counts against the actor's own two), one action in flight and 4 waiting, and a `requestId` is idempotent for 10 minutes. Every attempt that reaches the core is written to the new store `console-action-log` (`<config home>/console/actions.ndjson` and `actions.1.ndjson`, 1 MiB each, no free text) as a `begin` and an `end` line, and every other attempt is counted on one `summary` line per code and actor a minute (the 403 `forbidden-origin` and 415 `unsupported-media` the server answers before any actor exists on an action route too, on one line a minute per reason with actor `none`, in a bucket of its own that the 512-bucket cap never folds into overflow); when it cannot be written the action is refused `503 action-log-unwritable` and nothing runs. After an action that ran, the Console drops its cached reads that expire (the runs list, a run's status, the worker status) and ignores a read begun before the action ended, so the next `GET /api/runs` shows the state the action returned and not the list cached up to 2 s before; `doctor` and the projects list keep their own refresh floor across an action. The page refetches what it shows at once and drops a read already in flight, also on the live pages and after an unknown outcome or a stale refusal, and "Review again" waits for that refetch and builds nothing from the old revision. The dialog closes on a route change (Back included), the global shortcuts do nothing while it is open, focus returns to the opener when it is still on the page and otherwise to the main region, and a page re-rendered by its polls or left holds none of the action areas it took off the page. A 429 `action-rate-limited` says in `Retry-After` the whole seconds until the oldest counted attempt of the limit that refused leaves its window (tests pin the minute and the hourly limit). Routes, refusals and limits are in `console/README.md`; the commands are in `docs/reference.md`.
- **Console: every layer streams live, in one Layers view (feature 161):** `#/layers` and `#/layers/:project[/agent/:agent][/file/:file]` replace Fleet and shows, per project and checkout, the runs, their gates (with who decided: `autopilot`, "decided manually" for a direct command, or "decider not recorded" for a record written before this feature), briefs, reports, envelopes, prompts and worker logs, review state (a review file over 1 MiB reads "review not read: too large"), observed sessions with their audit lines (a log that cannot be read is listed as not read), the agent tree and traffic, and, for each harness, what is observed and why not; selecting an artifact or an agent opens its text as it is written. Everything arrives over the one `GET /api/live` stream, with no GET and no timer behind it. The core gained four channel kinds for it, `machine`, `layers:<projectKey>`, `file:<projectKey>:<fileKey>` and `transcript:<projectKey>:<agentKey>` (at most 8 distinct projects per `events` process, error code `too-many-projects`), a flag `doflow events --kinds [--json]` that lists the kinds a core follows (the Console reads it once per core child and answers `core-lacks-channel` for a kind an older core does not list; no version bump), a `runKey` on every `orchestrate --action list` row, and `by: 'manual'` on a manual `decide-gate` history entry (a direct command, typed by a person or by an attended agent for them: the runtime cannot tell which), which the timeline and the `gates` section carry. A paired device may open `GET /api/live` and the sessions and worker-run reads in `view` and `control` scope; briefs and task reports reach it only through `/api/live` lanes, and a worker run's result, status, log and transcript are also on the worker-run reads; every other route answers 403. Measured on loopback against this checkout's core (24 samples each): a new audit line shows after p50 82 ms (p95 86, max 89) and a new brief after p50 49 ms (p95 52, max 53); the targets are p50 under 300 ms and max under 1 s, and the worst case is about 1.2 s when a file-watch event is lost (the next 1 s pass finds the change; accepted). A LAN round trip is not measured. Agent questions and permission prompts stay not observed (the view says so). **Removed:** `GET /api/stream`, `GET /api/fleet`, `GET /api/transcript` and the `#/fleet` routes answer 404 with no redirect; the `doflow fleet` and `doflow transcript` verbs stay.
- **Console device pairing on the LAN (`doflow ui --lan`, feature 160):** the Console serves HTTPS on one private address with a certificate it generates (self-signed ECDSA P-256, one IP SAN per address, no `openssl`), on the remembered port or the first free one of 47380 to 47399, and prints one block: the address, the certificate's SHA-256 fingerprint, a one-use 5-minute pairing code, a link and a QR code. A phone pairs once (`POST /api/pair`), compares the fingerprint, and then holds a device credential (an `HttpOnly` cookie, or a Bearer token for a native client) that ends after 30 days without use. A paired device reads only `GET /api/info`, `/api/runs`, `/api/runs/:slug/:taskId` and `/api/workflows`. New actions: `doflow ui --action pair [--scope view|control]`, `--action devices [--json]` and `--action revoke --device <id>`. The device store is `<config home>/console/lan.json`, declared in the storage registry as `console-device-store` and `console-tls`. A browser-paired device is `view` for ever (only a native Bearer pairing can hold `control`); pairing failures are limited per address and only slow pairing down overall; unpaired callers get one 401 for every `/api` path; `Sec-Fetch-Site` other than `same-origin` or `none` is refused; the store refuses symlinks, non-regular or oversized files and folders that are not the user's; the certificate end date is checked while running.
- **`doflow orchestrate --action close --task-id <id> --note <why>` and the run state `CLOSED`:** a workflow run whose work ended outside the record (merged by hand, superseded, dropped) could only stay `RUNNING` or `AWAITING_GATE` for ever; this repository's own store held 21 such runs out of 67. `close` ends one. It needs a reason, keeps it in the run's journal as a `close-run` entry, changes no stage or gate status, clears the feature pointer, and refuses a run that is already `COMPLETED`, `REJECTED` or `CLOSED`. A closed run refuses further stages and gate decisions; `catch-up` answers `run-closed`; the implementation gate and the roadmap loop treat it as finished; `timeline` shows `close-run`. `status` on a rejected or closed run now prints `Stopped at <node>` instead of `Next: <node>`.
- **`doflow lifecycle --action overview --maintain`:** lists the workflow runs of this checkout that are still open and have recorded no step for over a week (`staleRuns`: a count and up to ten rows, oldest first), with a `next` line carrying the `close` command (FU-hc218m). They do not count towards `pending`, and the field is absent when there is none.
- **`doflow-run render-page [--slug=<slug>] [--out=<file>] [--diagrams=auto|inline|cdn|source] [--json]`:** writes one self-contained HTML page from a feature's chain documents (requirement, design, interface contracts, data model, plan, decisions, state and audit, whichever exist), with a contents list, light and dark colours and a print layout. The Markdown is never modified and its text reaches the page escaped. Diagrams are embedded as images when `@mermaid-js/mermaid-cli` is on `PATH`, and shown as source otherwise; `--diagrams=cdn` instead makes the page load Mermaid 11.17.2 from jsDelivr when opened (one file, checked against a pinned hash), which is never chosen for you. User-invoked and outside the chain, like `render-diagrams`. The page is written to `<feature dir>/page.html`.
- **`render-page` embeds the images a document shows:** a local `![alt](path)` image of type SVG (including `.drawio.svg`), PNG, JPEG, GIF or WebP now appears in the page, which stays one self-contained file; the `--json` result gains `images` with the counts embedded and left out, and the note names each one left out. Only a file inside the checkout is read, judged by the file a link resolves to, never by its name; a file over 5 MB, an image past 20 MB of embedded images on one page, another type, a file outside the checkout and an unsafe path are left out, and an `http(s)` image becomes a link instead of a request.
- **`doflow-run review-pack --task-id <slug> [--json]`:** writes `<feature>/review-pack.md` from the feature's records, with no model call: the result, every decision the agent or autopilot took with its reason and undo line, each gate and who decided it, the verify runs and whether the latest is on the head commit, review findings by severity and those accepted without a fix, open items, and what the records cannot show. `/do-flow` runs it as its last step.
- **`doflow roadmap --action report [--run <id>]`:** one table for a roadmap run (row, title, class, status, hold and its reason, decisions taken by the agent or autopilot, open items, the row's review pack), written to `agent-docs/roadmap/roadmap-report.md` and regenerating each row's pack.
- **Decisions carry an undo line:** `decision --action add` takes `undo` (how a person reverses the decision) and requires it for a decision adopted unattended; `decision --action list --by user|agent|autopilot` filters by who decided.
- **`doflow-run render-drawio [--slug=<slug>] [--level=<name>] [--icons=<dir>] [--force] [--timeout=<seconds>] [--json]`:** writes an editable draw.io draft of each `design/c4/<level>.puml` to `design/presentation/<level>.drawio`, for presenting; the PlantUML source stays the source of truth. An element gets a product icon when `design/presentation/icons/` (or `--icons`) holds `<name>.svg` or `<name>.png` matching its sprite or technology; DoFlow ships and downloads no icons, and the verb lists the file names it looked for. With a `drawio` binary on PATH (or `DOFLOW_DRAWIO`) it also exports `<level>.drawio.svg`, which `render-page` embeds. A draft edited by hand is not overwritten without `--force`, and a symlinked output path is refused. Inside one container, elements joined by relations are placed in one column per step of the chain, left to right; a relation that passes over a column runs through an empty slot kept for it there, so it does not run through a sibling, and elements no relation touches sit in a grid below. A relation between elements of different containers has its path written out of and into each container, so it runs through no shape either, and written paths are set apart where the layout has room: a gap between columns and the space under a container's title grow with the relations that turn there, while in a crowded container two relations can still share part of a line. A diagram routes at most 2000 passed columns; past that a relation is left to the router. A relation between neighbours in one container, or between an element and a container around it, is left to draw.io's router. A direction hint (`Rel_U`, `Rel_D`, `Rel_L`, `Rel_R`) is read as a plain relation.
- **Optional discipline sections for `requirement.md` and `design.md`:** `templates/doflow/discipline-sections.md` holds the parts a feature adds when it has a user interface (screens and states, interaction, accessibility, components reused), a language model (task and model, prompts and context, evals, failure modes), a data pipeline, infrastructure work, or a public library, CLI or SDK surface. Both templates point at it from one comment; a plain service adds none of it and the numbered sections are unchanged.
- **Console:** a closed run is listed under Finished with a `Closed` badge, its rail shows the steps from the close on as not reached, the run page says when it was closed, and the Finished tile counts closed runs when there are any. A stale run's page names the `close` command. A run named after its feature shows the name once in the run list instead of twice.
- **`doflow tools` lists every external tool:** `--action status` (the default) is read-only; with no `--tool` it prints all registered tools, with `--tool` only those named, required first, then optional: present or absent, what the tool unlocks and, for an absent one, the install command chosen for this machine plus the `doflow tools --tool <id> --action install` form. It is read-only and works without a terminal; `--json` carries the same data (`role`, `unlocks`, `install`). `install`, `update` and `uninstall` still need `--tool` outside a terminal and confirm every command separately.
- **Install routes: one managed route, manual steps, a time limit:** the first route for a platform is the managed one; it is the only route `--action install` runs, and its `update` and `uninstall` commands must use the same installer (or the tool's own binary for a self-update), which the registry validator checks. Other routes are listed as alternatives with their evidence and never run; DoFlow updates and removes only what it installed through the managed route. A step that needs administrator rights is a `manual` step (`command` and `reason`): shown as "run it yourself", never run, and DoFlow runs only an allow-list: a command (status, install, `after`, update, uninstall) must start with the tool's own program or its route's installer (`brew`, `npm`, `cargo`, `uv`, `pipx` or `apt-get`) and no word of it may name `sudo`, `doas`, `su`, `pkexec` or `run0`, by name or by path. A shell, `env`, or an interpreter given inline code (`-c`, `-e`, `-p`, `-E`, `--eval`, `--print`) is run only as `<program> --version`. A status command, which runs on every list with no confirmation, is the tool's program and one flag or subcommand (`--version`, `-version`, `gain`), and every status command of a tool names the same program. A deny-list of wrappers could not be complete (`nice sudo x`, `npx sudo x`, `busybox sh -c`). The registry validator rejects everything else and the lifecycle refuses it again just before it runs a command: result `refused`, exit code 1. `agent-browser` runs `agent-browser install` after its npm install and lists `agent-browser install --with-deps` (installs system libraries with sudo; the official page says Linux needs it) as a manual step. `rtk` stays on `cargo` (managed), `brew` is an alternative; `git` on Linux is `sudo apt-get install git`, shown and never run. Each status check and installer probe is cut off after 5 s and reported as `timeout` (`inspection-timeout` in `--json`); the list still prints and exits 0. The line and `--json` (`timeout.statusCommand`, `timeout.message`) say it did not answer in time and give the tool's own status command to run; a process the check started is ended with it; `update` and `uninstall` give a `skipped` result for that tool (exit 0) until a later list gets an answer. The checks run side by side, so `doflow tools` takes about 0.7 s where it took 1.6 s on one machine; on a timeout, and on Ctrl-C, SIGTERM or exit while checks run, DoFlow ends the check and every process it started.
- **Registry: `jq`, `git`, `bash`, `ripgrep`, `drawio`, `python3` and `agent-browser`** join `rtk`, `graphify`, `semble`, `mermaid-cli` and `plantuml` in `core/registry/external-tools.json`. Each tool has a `role` (`required`: jq, git, bash) and an `unlocks` line, and `install` can hold several `routes`, each naming its installer, platforms and the official page it came from, with an optional `after` step. DoFlow runs only the first route of a platform (the managed route); a route that needs `sudo` is shown and never run. `rtk` gains `brew install rtk-ai/tap/rtk`, `graphify` gains `pipx install graphifyy`. `bash` and `python3` carry no install command because their official pages give none. `agent-browser` installs through `npm` or `brew` and then downloads its browser as a separate confirmed step.
- **`doflow doctor` External Tools section:** lists each absent tool, required first, with its role and the one command that installs it, or one line when none is absent. An absent tool is not a finding and does not change the exit code. In `--json`, `externalTools[]` carries `role` and, for an absent tool, `install`; a present tool has no `install` key.
- **Guard `test/guards/external-tools-registry.test.ts`:** every binary the shell scripts probe with `command -v`, every binary a `render-*.sh` step runs, and every installer, prerequisite, command word and MCP server command in the registries is in the registry or in a short commented allow-list.
- **`doflow models --action bind|unbind` and a model per tier per harness:** `bind --harness <id> --tier light|standard|frontier|orchestrator [--model <id>] [--allow-unlisted]` writes `workers.models.<harness>.<tier>` in your user settings file through the settings writer (lock and `<file>.config.bak`); `--model` must be an id in the harness's own list (the three closest are shown otherwise), without `--model` on a terminal it syncs and offers a numbered pick, and without a terminal it exits 2. `unbind` removes a slot. `workers.models` gains a fourth key, `orchestrator`, for the role that runs the plan (agent owner `delivery-lead`): the bound id, else the main session's model on its own harness, else the bound `frontier` id, else the harness default. It applies to a headless launch, the dispatch record, the brief's `Model:` line, `doflow models --action list` and `doflow rules`, which now lists every installed harness's three tiers and orchestrator and names `primary.harness` and `primary.model`.
- **Model listings are untrusted output, and `models` covers package workers:** `sync` keeps only ids the settings model-id check accepts (a leading dash, whitespace, a control character or more than 120 characters is dropped, with a count in the sync line), strips escape sequences and control characters from display names, reads at most 256 KiB of a listing (the process is ended past it) and keeps at most 500 ids, saying when either cap was hit. `bind`, `unbind`, `list`, `sync` and the tier view take every worker the worker verbs know, including an active package worker that declares `modelList` and a model flag. Two syncs running together keep both entries (the catalogue is re-read and merged under the state-file lock). A catalogue entry written before model lists existed reads as having no list. The orchestrator's main-session step counts `primary.model` only when the hook observed it or the user settings file declares it; a project, local or env value cannot pick it. `bind`, `unbind` and `advise --action configure` exit 1 and write nothing from a worker session (`DOFLOW_SESSION_ROLE` set and not `main`); that is defence in depth, not a boundary.
- **`worker.modelList` in the harness registry:** how each harness's own CLI lists its models (`agy models`, `opencode models`, `pi --list-models`, each with a closed parser set: `lines`, `tsv-first-column`, `table-column:<name>`), or `none-recorded` with the reason (claude, codex, copilot, and kiro, whose `chat --list-models` opened a login portal and was not verified). The registry validator checks the shape.
- **Guard G92 (`test/guards/template-topics.test.ts`):** one template owns each topic. It reads every `## ` heading of every file in `core/shared/templates/doflow/` (outside fenced code and comments, the number stripped) and fails on a heading with no row in its topic table, on a heading whose topic another template owns (a pointer section such as a `Data Model` heading in `design-template.md`), on a topic row whose owner no longer carries one of its titles, on a template no row names, and on a topic with more than one owner unless it is listed as pending with the open question that would remove the overlap (today the feature-level `History` and `Open Questions`).
- **`doflow sessions-history` (feature 152):** `doflow sessions-history [--days <n>] [--limit <n>] [--project-root <path>] [--json]` aggregates completed workflow sessions within a retention window (default 30 days, maximum 90 days, capped at 500 records and 4 MiB output). It extracts stage durations, worker attempt/retry counts, token costs with model breakdowns, and relative project paths (`{anchor, rel}`). Telemetry is strictly `"measured"` or `"unknown"` with unrecorded counts preserved as `null`. It is read-only, takes no locks, performs no worker executions, and runs no upkeep (`NO_UPKEEP`).
- **`GET /api/sessions-history` and Compare route in the Console (feature 152):** exposes sessions history data via authenticated endpoint `GET /api/sessions-history?days=<n>&limit=<n>` with input validation (`days <= 90`, `limit <= 500`). The Console web client adds route `#/compare` with interactive session pickers and `#/compare/:slugA/:taskIdA/:slugB/:taskIdB` for side-by-side run comparison, metric deltas, stage alignment, and cost/token breakdown. Sessions view (`#/sessions`) gains a `[History]` tab listing finished workflow sessions with 1-click comparison selection. Development fixture `--history` seeds completed feature, bug, and refactor runs across multiple task classes.
- **`doflow advice-picks` (feature 151):** `doflow advice-picks [--kind <id>] [--json]` reads a project's advice records over the last 90 days and reports 91 UTC dates with read or unknown coverage, at most 32 kinds and the newest 50 picks, with older and skipped records counted. It omits questions, instructions and other unlisted record fields, masks the output and withholds answers that are not safe labels. It takes no lock, makes no model or network call, writes nothing and runs no upkeep.
- **`doflow worker-matrix` (feature 151):** `doflow worker-matrix [--json]` reads the installed harness registry and reports worker and orchestration capabilities, with at most 32 cell names per group, eight evidence entries per cell and a 1 MiB body cap. Evidence is masked before truncation. It runs no harness or probe, opens no network connection, writes nothing and runs no upkeep.
- **Console management screens (feature 151):** Settings, Advice, Follow-ups, Health and Workers provide read-only views of settings and their layers, advice, follow-ups and goals, doctor and storage results, and the harness capability matrix. The seven GET routes are `/api/settings`, `/api/advice`, `/api/followups`, `/api/followups/:id`, `/api/doctor`, `/api/storage` and `/api/workers`. The development fixture's `--manage` mode adds a management world to its scratch project; it cannot be combined with `--empty`.
- **`doflow worker-log`, `doflow worker-result` and `doflow worker-runs` (feature 150):** three read-only verbs over one feature's worker run store, run in a project. `worker-log --worker-run <runId> --stream out|err [--slug <slug>] [--cursor <c> | --before <c>] [--json]` prints one masked page of the run's `out` or `err` log: the tail without a cursor, forward from `--cursor`, or backward to `--before`. A page covers at most 131072 file bytes and its pieces at most 204800 JSON bytes, a line longer than 32768 bytes is cut into pieces marked `cut`, and `log` is `open`, `waiting`, `gone` or `none`. The file is `worker-output/<runId>.out.log` or `.err.log`, formed from the run id and stream alone, so `<runId>.last.log` is never opened and no path is read from the run record. `worker-result --worker-run <runId> [--slug <slug>]` prints exactly the run's result fields (`phase`, `endState`, `endedAt`, `reportStatus`, `readOnly`, `isolation`, `resultOffered`, `withheld`, `quota`, with the run's ids and harness) and nothing else from the record. `worker-runs [--slug <slug>]` lists every run in the store, ended and child runs included, the newest 100 by `createdAt` with the rest counted in `limits.notShown`; without `--slug` it uses the feature of the current branch. Without `--slug`, `worker-log` and `worker-result` read the store that holds the run. Exit 0; 1 `unknown-run` (or, for `worker-log`, `log-unreadable`); 2 `usage` or `store-unreadable`. None of them takes a lock, probes a process, writes telemetry or runs upkeep (all three are in `NO_UPKEEP`).
- **Worker log channels on `doflow events --follow` (feature 150):** `worker:<runId>:out` and `worker:<runId>:err` follow the run's masked output file, read as `worker-log` reads it. The first frame is a `snapshot` `{log, ino, from, to, pieces, phase, end}` with `log` `waiting`, `open` or `none`; later frames are `append` `{from, to, pieces, phase, end}`, and the envelope id is the byte cursor `<ino>:<offset>:<n>:<ms>`. Only whole lines are sent until the run has ended with the stream's output pointer. The file is checked on a watch event, by the 1 s pass, and every 250 ms while the run has not ended; one check sends at most two `append` frames. A replaced or shortened file gets `reset` `replaced` and a new `snapshot`; a file seen on this channel and then absent for 2 s while the run has not ended, or absent after the run ended with its output recorded, gets `gone`. Any other worker stream, `worker:<runId>:last` included, is refused (exit 2). The `tasks:<slug>` channel gains a `runs` section (`worker-runs`) and `worker:<runId>` a `result` section (`worker-result`).
- **Five `GET /api/worker-runs/...` routes in the Console (feature 150):** `GET /api/worker-runs/:slug` (`worker-runs`; on a core without that verb, one `worker --action status` per active attempt, at most 16, marked `source: "active-attempts"` and `limits.ended: "not-checked"`), and per run `/:runId/result` (`worker-result`), `/:runId/status` (`worker --action status --worker-run`), `/:runId/log?stream=out|err[&cursor=<c> | &before=<c>]` (`worker-log`) and `/:runId/transcript` (the run's transcript in the current project, read once per request). The slug, run id and query are checked before any verb runs (400 `usage`); a core that lacks the verb answers 501 `core-lacks-verb`. A remote phone session cannot use them (403 `phone-scope`).
- **Session screen with four worker tabs (feature 150):** `#/session/<slug>/<taskId>` shows one run's chain as an outline tree of its main session, stages and gates, tasks, attempts and worker runs, with each child run under the run that granted it. Up, Down, Left, Right, Home and End move in the tree and Enter or Space selects; the selection is kept in the hash as `/main`, `/stage/<id>`, `/gate/<id>`, `/task/<id>`, `/attempt/<task>/<token>` or `/worker/<runId>[/<tab>]`, and a segment that fails its pattern is the not-found view with no fetch. A selected worker run has the tabs Log, Transcript, Result and Process (Left, Right, Home and End move between them). Log shows stdout and stderr from the log route and the log channels, holds at most 1048576 bytes per stream, has Load earlier and Jump to newest, and reads forward every 3 s while push is down. Transcript is read once; Result and Process come from the `worker:<runId>` channel or their GET. On a core without the verbs, each tab says that the core does not provide it. The recorded log lag p95 is 188.5 ms over 24 samples, measured as a render in a Node element shim, not a browser paint, on one machine; a headless Chrome script passed its ten checks of the screen. No person has reviewed the screen, and no Windows run is recorded.
- **Chain links (feature 150):** a "Chain" link to `#/session/<slug>/<taskId>` on the Now run row and gate card, beside the step counter in the Run view's head and in the Tasks head, and one palette target per run labelled `<slug> / <taskId>` with the hint `Chain`. The existing links keep their targets, text and order.

### Changed
- **CI runs on `develop` pushes, type-checks the root and blocks on the hook suite (row 181):** `cross-os-tests.yml` now also runs on pushes to `develop`, gains a root `npm run typecheck` job, and treats `test/verify-hooks.sh` as blocking. The release workflow gains a `rehearse` job: a from-nothing install on the preflight Node pin, which `verify-artifact` needs; it runs `release:rehearse --skip-preflight` because the rehearsal's own preflight stage rejects the tag it runs on (`tag-unused`, `stable-allowed`) and the workflow's `preflight` job already owns those checks, and `--skip-suite` because the `test` job already runs the full suite sharded on both OSes, and rule R15 requires both flags. Guard G51 reports a release workflow that lacks it. `npm run gate` runs the local gate on a shared clone of a commit. `CONTRIBUTING.md` gains a repository facts table that guard G46 checks. Not yet proven on CI: the `rehearse` job first runs on a tag push.
- **Rule 3 refuses only the effort key for a keyed effort (row 180, FU-h2f2aa):** a harness whose effort travels as `<flag> <key>={effort}` may carry other `<flag> key=value` pairs in its recipes. A pair that sets the effort key (`<flag> <key>=…`, `<flag>=<key>=…` or a bare `<key>=…`) is refused, and so is the flag when its key cannot be read. An unkeyed supported effort keeps the blanket refusal, and an `unknown` effort is not checked, as before. No shipped harness changes.
- **The Console home reads Now (row 180, FU-7z587h):** its heading, crumb, title and the `g r` shortcut's label say Now; the route id `runs`, the shortcut id `go.runs` and the `#/` route stay.
- **`app.css` is reduced, then held to a tested budget (row 180, FU-zxsvea):** rules no Console file can match, a repeated and an overridden declaration go, and rules with equal bodies are merged within their own section; the file goes from 155,982 to 153,749 bytes (measured on 2c5edda8). It stays above 128 KiB because every remaining rule is used or a documented component, so the budget is restated at 155,648 bytes (152 KiB) in `console/DESIGN-v2.md` section 11 and held by `console/test/budgets.test.ts`. The file is not split.
- **`test/runtime/` mirrors `src/runtime/` (row 167):** a module `src/runtime/<dir>/<m>.ts` is tested in `test/runtime/<dir>/`, in `<m>.test.ts` or `<m>-<aspect>.test.ts`; a test of a top-level module, and a verb test that spans folders, stay at the top of `test/runtime/`. Three modules move into the folder they belong to: `recovery.ts` into `verification/`, `model-router.ts` into `models/` and `context-pack.ts` into `context/`. No behaviour changes; the published file list keeps every path except those three. Guard G90 (`test/guards/test-mirror.test.ts`) keeps the mirror.
- **`show` and `act` need a passing local result (row 175), a change in behaviour:** `advice.kinds.<kind>` takes `show` beside `off`, `shadow` and `act`. A kind set to `show` shows the model's answer, and keeps the static decision, only where the caller displays answers (`advise --action ask --kind`) and only while its local result stands at `show` or `act`; `act` raises a decision only at standing `act`. Anything below runs in shadow with the warning `LOCAL_RESULT_UNMET: <standing>: <reason>`, which replaces `BENCH_BAR_UNMET`. A kind left unset is shadow, as in row 174; a rollout profile cap of `shadow` or `staged` lowers `show` too, and `claim-support` stays held at shadow. No shipped verdict ever passed, so no kind acted before and none acts now until you store a passing result.
- **`advise --action report --json`: `localResults` replaces `verdicts`, and each kind gains `followed` and `agreement` (row 175):** the text form's "Bench verdicts" list is now "Local results", and `modes` counts `show`. A reader of `verdicts` must read `localResults`.
- **`bench advice-gate` prints only (row 175):** it scores a kind's heldout corpus cases with the replay scorer (`expected` as the label, `staticPick` as the rule) and prints the figures with no bar and no standing; it stores nothing, and `--write` and `--freeze` are refused as unknown options (exit 2). `--kind rerank` prints nDCG@5 per arm with no bar.
- **Advise messages name the provider by its id (row 175):** the endpoint, version and missing-model messages of `advise --action configure` and replay say `provider <id>` from the registry, and a missing model is told to be installed with that provider's own tool, instead of naming one product.
- **Console: the Advice page shows local results (row 175):** each stored result re-judged now, with why it is stale or its case set changed, the `show` mode count, what you did with the picks you were shown and the agreement with what you did; it says that an answer is shown or acted on only for a kind set to `show` or `act` whose model has a passing local result, and names the replay command. The gate section about a shipped verdict is gone.
- **`worker.controlChannel` replaces `worker.steering` (row 170), breaking for a package worker that carries `steering`:** every worker block, built-in or package, now needs a `controlChannel` entry, and a descriptor that still carries `steering` is refused with words that name `controlChannel`. 2.5.0 was the last version that accepted `steering`. Replace the key: a package worker that declares no channel adds `controlChannel` with `status: "unknown"`, `evidence: []`, `verification`, `verifiedOn` and a `reason`. Nothing reads the old key.
- **The start limit moved from the Console to the core (row 170):** `start-session` refuses `start-rate-limited` (`{started, max, retryAfterSeconds}`) when an actor has started 6 sessions in the last hour, counted over every started session it created, ended or not, in this project's store under the lock and in every other indexed project's store read just before it. The Console no longer holds an hourly start limit of its own, and it does not count `session-send`, `session-steer` or `session-stop` against its action limits (6 a minute and 30 an hour per actor, 20 a minute per Console): their limits are the core's. The Console maps the core's refusal to 429 with `Retry-After`.
- **The Console action log records `textBytes`, not `textChars` (row 170):** a prompt's or a message's size is its UTF-8 byte count. The old field name is not written and not read. The text is still never logged.
- **A pi session takes its first prompt on stdin (row 170):** with Pi's channel `supported`, `start-session` starts pi in `--mode rpc` and sends the prompt as the first record, so it is no longer an argument visible in the process list, and `prompt-in-argv` no longer applies to pi. A first text starting with `/` is refused `command-not-allowed`.
- **A kind left unset takes the one dispatcher path (row 174), a change in behaviour:** with advice on and a decision model set, a kind with no `advice.kinds.<kind>` setting now records in shadow, and with no decision model it makes no call. Before, an unset `task-class`, `tier` or `review-depth` took a direct ask in `classify`, `brief-tools` and `review start` that could show an answer no bench had measured, or raise review depth with no passing verdict; that path is gone. Consequence: with advice on and a model set, every kind not set to `off` makes a detached shadow call, `claim-support` included (it was off while unset). Set `advice.kinds.<kind>` to `off` to stop one. A rollout profile still caps every kind.
- **`doflow advise --action ask` honours `advice.kinds.<kind>` and the rollout profile's cap (row 174):** with `--kind`, `off` makes no call and prints `status: off`, `shadow` records the pick through the detached child and prints `status: shadow` and no answer, and `act` prints an answer only for a kind past the bench bar. Before, it always asked and printed the answer. A question with no `--kind` follows the profile cap alone.
- **`doflow classify` records no task-class outcome (row 174):** the outcome it appended was the classify verdict itself, not an observation of the pick. Nothing links a pick to the class the workflow finally ran under, so none is recorded. Guard G31.4 follows.
- **`mcp-need` names the `do` skill in `askedBy`, and the report lists only kinds a caller asks (row 174):** `advise --action report`, `advice-picks` and `doctor` list only kinds a caller asks (`tier`, `task-class`, `verify-risk`, `review-depth`, `mcp-need`, `claim-support`). A stored pick of a kind since removed (`followup-triage`, `rerank`) does not crash any of them: the report still shows it under its kind, and `doctor` adds no row for it.
- **codex's result parser is a field map (feature 171):** `codex-exec-json-v1` is now the `structuredOutput.fieldMap` of the codex row in `core/registry/harnesses.json`, compiled when the parser module loads; the parser id, the `PARSERS` ids and the reports are unchanged, and the codex tests pass unchanged. Two inputs differ, and both are accepted: a codex `turn.completed` with a usage part past 2^53 now reports no usage, because usage is null unless every part and the sum are safe integers (as for the Pi parser); and a declined codex `command` that is an object with no usable `toString` used to throw inside the parser, and now counts as a denial with an empty detail. No real codex stream has that shape. Codex's descriptor digest changes with the map, so a cached codex readiness check runs once more on the first run after the update.
- **The `--target` list is in registry order:** `claude, codex, opencode, pi, copilot, kiro, antigravity`. The help text, the `valid:` error and the order of installed targets follow it. Only the order changes; what each target installs does not.
- **`session-context.sh` records `started_run`:** when `DOFLOW_STARTED_RUN` holds a worker run id (`w-` and 12 hex digits, set only for a session started with `worker --action start-session`), the hook writes it to `git-context.json` as `started_run`; any other value is ignored and the field is left out. The session's environment drops the worker and primary identity variables (`DOFLOW_WORKER_RUN`, `DOFLOW_PRIMARY_*`).
- **`contextCapturedAt` replaces `startedAt` on a main-session record (breaking for readers of the JSON):** `doflow primary --action observed --json` named a session's time `startedAt`, but the value is the `captured_at` of `git-context.json`, which every `SessionStart` rewrites: the last context capture, not a start. The key is now `contextCapturedAt`. A node of `doflow fleet --action tree --json` carries both keys: `startedAt` is null for a `main-session` node and `contextCapturedAt` is null for every other kind. There is no alias. The stored record is unchanged (`captured_at`), and the Console reads the new key and says "context captured".
- **Console: the loopback session scope is `local` and the Console is no longer read-only:** the scope was named `read` and granted only reads; it is `local`, reads everything and may act (feature 162). A paired device's `control` scope, which was stored and granted nothing, now grants the three action routes over the native transport; `view` is unchanged. The `README` and `doflow ui` reference no longer call the Console read-only.
- **One key-sorted JSON in `src/runtime`:** the compact digest form and the sorted-tree form each live in `src/runtime/canonical-json.ts` instead of thirteen private copies (FU-dfj1d5). Output is byte-identical, so no stored digest or printed report changes.
- **One plain atomic writer in `src/runtime`:** the feature pointer, the decision register, the history archive and the intake manifest write through `writeFileAtomic` in `src/runtime/write-file-atomic.ts` (FU-8nyfpx). Writers with their own lock, durability, file mode or temp-name rule keep their own code. The storage guard counts a `writeFileAtomic` call as a write, so each caller stays a declared writer.
- **`/do-execute-plan` works in the session by default:** the skill no longer assumes subagents. The session works each task in the role of the task's plan owner; a subagent is used where it buys what `ORCHESTRATION.md` names (side-by-side groups with disjoint write sets, a long task kept out of context, a reader not anchored on the author) and the tool has them, so every harness can run the plan as its own orchestrator. Two rules are new in the skill: a fix that fails again for the cause it fixed, or a retry the runtime refuses, is treated as a plan problem (re-read the task against `design.md`, then amend the plan or report), and each phase checkpoint compares what was built with the phase's `Delivers` in `plan.md` and reports a drift. `task_attempts.md` says which `--mode` records which executor (`subagent` a dispatched agent, `sequential` the session, `manual` a person); `parallel_dispatch.md` says a task worked in session writes no report file and that a per-phase review needs a reviewer who is not the author; the delivery-lead spec says the session that takes the lead's role may work the tasks itself. Claims, evidence and gates are unchanged. `docs/guide.md`, `docs/reference.md` and the `/do`, `/do-implement` and `/do-code-review` skill texts say the same.
- **Guidance and skill wording (independent audit):** `do-flow` names the Finishing section of `references/ORCHESTRATION.md`; `do-code-review` sends a review of the session's own change to the `reviewer` agent; `MODEL_SELECTION.md` agrees with its tier table (`light` for 1–2 files), says phase review is at most once, and says Claude Code is the harness that reads `effort:`; `ORCHESTRATION.md` lists a long task kept out of context as a reason to delegate. Five passages that repeated a rule from the same file are removed.
- **Unattended stages decide and go on:** a stage run unattended now adopts the recommended option even when it changes a contract or behaviour beyond the request, and records it with an undo line. Before, that case halted the row. It still halts when no option can be recommended, a permission is denied, or the step would send content off the machine, start a paid run as the person, or delete what the run did not create. Gates stay with the loop. `/do-flow` now reads `attendance` and asks nothing when unattended.
- **Agent files carry only the keys each tool documents:** Copilot agent files no longer get `effort` or `model: inherit`, and Antigravity agent files no longer get `effort`; the lists live in `core/registry/contracts.json` `agentFields` with their source page. The Codex agent descriptions now equal the shared specs (a test keeps them equal), and the five specialist descriptions say when to use the agent. Claude Code, Kiro and OpenCode agent files are unchanged apart from the description text.
- **C4-PlantUML sources:** an alias may be used once across elements and boundaries; a second use is refused with its file and line. Before, a boundary and an element could share one.
- Model selection guidance says where reasoning effort lives: it is a separate dial, set as each agent spec's `effort:` and dropped by a harness that has no such setting. The tier table gets no effort column. Two sentences that repeated the model-identifier rule are merged.
- **Orchestration guidance (`references/ORCHESTRATION.md`):** the role rule no longer tells the main session to delegate all discovery, research and edits. It now delegates for what delegation buys (parallel work on disjoint write sets, a reader not anchored on the session's view, a review of its own change) and otherwise works in the session. A new Finishing section says to finish the asked work, work through ordinary obstacles, report deliberate blockers and close with a self-contained report. The file's size is unchanged (context rails untouched). `MODE_Orchestration.md` drops three generic bullets and its "enable delegation mode" trigger.
- **`do-execute-plan` skill:** step 6 no longer requires a subagent for every task: a lone small task may run in the session, with the same claim and evidence in the task ledger. The skill's size is unchanged.
- **Diagram guide (`references/DIAGRAM_GUIDE.md`) and `design-template.md`:** the guide gains §8, what each diagram slot has to show (actors and outside systems at C4 Level 1; runtime, call form and payload at Level 2; new and changed components at Level 3; the failure outcome of each decision in a journey; event and guard on each state transition), with one test: a diagram stays when it shows a boundary, a branch, a direction of flow or an order that the text beside it does not, and three boxes in a row become a sentence and `N/A: [why]`. The design template's placeholders now model that detail. The guide's older rationale paragraphs are shortened to pay for the section, so the loaded context of the `feature` class is unchanged; two anti-pattern rows the new section covers are removed.
- **`do` skill:** the dispatch step says "the request's first word" instead of `$1`, a placeholder only one of the eight harnesses substitutes.
- **`doflow fleet --action projects`:** hides only test scratch (a path under a `doflow-test.noindex` folder); a project a person keeps under `/private/tmp` or the OS temp folder is listed and carries `temp: true`.
- **`doflow models --action sync` reads each harness's own model list:** `offeredModels` comes from the listing command instead of a hard-coded table of vendor names (`DEFAULT_MODELS`, removed). A harness with no listing command gets `offeredModels: []` and a `modelList.reason`; a failed listing (not logged in, offline, no answer in 20 seconds) keeps the previous list marked `modelList.stale` and still exits 0.
- **`doflow models --action list --json` is `{ primary, bindings, harnesses, models }`:** the observed-model rows moved to `models`, and `harnesses` holds the per-harness tier rows (`{ harness, light, standard, frontier, orchestrator, orchestratorSource }`, installed or bound harnesses, package workers included). A tier value is the bound id, `null` for the harness default, or `unresolved:<reason>` when `workers.models` cannot be read; the field never reads `null` for an unreadable setting. A script that read the model rows from the top-level array must read `models`.
- **`doflow rules --json` `tiers.models` changed shape:** it was `{ <worker>: { <tier>: <id>|"unset" } }` for every known worker (or one `unresolved:` string when `workers.models` was invalid). It is now `{ bindings, primary, harnesses: [...] }`, the same per-harness rows as `models --action list --json`: `null` means the harness default (it was `"unset"`), the orchestrator role and its source are added, an unreadable `workers.models` gives `unresolved:<reason>` in each tier field, and only installed or bound harnesses have a row. The text output lists the same rows.
- **Antigravity's `--model` flag is recorded as supported:** its `--help` prints to stderr, which the 2026-11-07 cli-check already reads; a `workers.models` binding for antigravity is now passed with `--model`.
- **`workers.models` is written by `doflow models --action bind`**, not only by hand (`config set` still refuses it). Guidance (`MODEL_SELECTION.md`, `do-execute-plan`, `do-code-review`) says to pass the brief's bound model id when its `Model:` line names one, else translate the tier, and never invent an id.
- **Five harnesses read an `unknown` login with a reason, not a guessed one (feature 172):** codex, opencode, copilot, kiro and antigravity have no recorded help that names a status command and what its exit codes mean (kiro-cli is never run by DoFlow agents), so each now shows `unknown` with that reason in doctor, `models --action sync`, `start-options` and the Console, where the old probes showed a login read from a credential file, a token variable or `gh`. Nothing is blocked for this: only `logged-out` makes a harness not startable. Startability is unchanged from row 165: copilot, kiro and antigravity stay not startable for `no-main-session-shape`, and codex and opencode stay startable with an `unknown` login (the start form warns `login-unknown`).
- **A harness that is not installed reads `unknown` (`not-installed`), never logged out (feature 172):** the readiness `login` fact and the doctor cell no longer turn a missing binary into a login answer. After this change every descriptor's digest differs, so cached readiness records read `probe-stale` and are probed once more, and a harness reads `unknown` (`never-checked`) until `doflow models --action sync` or `worker --action probe` has run its recipe once.
- **Login fields changed shape (breaking for readers of the JSON):** `doctor --json` `workerPool.harnesses[]` drops `loginState` and `reloginHint` and gains `login` (a `LoginAnswer`) and `synced`; the text line reads `login: <cell>`. `start-options` `login` was `{state, checkedAt}` and is a `LoginAnswer`. The warning `login-not-checked` is replaced by `login-expired` and `login-unknown`. The `loginState` of `models --action sync|list|describe --json` is one of `logged-in`, `logged-out`, `expired` and `unknown` (the old `uncalibrated` is gone) and is read from the store; the synced harness no longer carries `reloginHint` or `loginCheck`, and the catalogue file drops `loginState`, `reloginHint` and `loginCheck` when an older one is read.
- **`--target gemini` is an unknown target, and a gemini worker id is an ordinary unknown id:** the retirement notice and the retired-worker-id advisory are gone, so both read as for any other unknown name (an unknown-target error; a dangling worker id or an enum error). Cleaning a machine that still has Gemini files is unchanged: the next `install` or `update` sweeps them, and `reconcile` drops a `gemini` pin and says so.
- **The Claude pointer is `guidance/pointers/claude.md`:** it was `claude-gemini.md`, a name from when one pointer served Claude and Gemini. The next `update` installs the new name and prunes the old copy (unchanged since DoFlow wrote it).
- **The hooks envelope document is `ENVELOPE.md`:** it was `ENVELOPE_MIGRATION.md`; it states the live envelope-v1 contract. The installed copy under `~/.doflow/shared/hooks/` moves with it.
- **`~/.doflow/.install-manifest.json` keeps a `tools` entry only for a harness the registry lists:** the file carried every earlier entry forward, so a retired harness (`gemini`) stayed listed. The next `install` or `update` drops it.
- **`do-paths.sh` JSON has no `layout` field:** it became always `structured` once the flat layout was removed, so the field was dropped.
- **`rollout.profile` no longer says it controls the code graph, and the `graph` profile capability is gone:** no profile did after the graph fallback was removed. `doctor --json` no longer carries `rolloutProfile.profile.capabilities.graph`; the reference and the key's description follow.
- **The chain templates give every topic one owner (row 179):** each topic has one section in one template, and another template names it in at most one line inside a section it owns. Interface contracts are in `specs.md` §1 `Interface Contracts`; the data model and its flows are in `data-model.md` §1 `Data Model` and §2 `Sequence / Data Flow`; assumptions of every stage are in `requirement.md` §8 `Assumptions`, whose table gains a `Stage` column (`requirement` or `design`) and which a later stage appends to, numbering on from the last `A#`; the decisions a plan rests on are the rows of `plan.md` §3 `Research & Decisions`; the finished tasks are the `Task Ledger` of `state.md`. Removed: `design.md` §6 `API / Interface Contracts`, §7 `Data Model`, §8 `Sequence / Data Flow` and §11 `Assumptions` (`Components & Boundaries` keeps one line pointing at `specs.md` and `data-model.md`), `plan.md` §5 `Data / Contracts` (`Components & Changes` cites contracts by `IC-###` id and entities by name) and the key decisions in `plan.md` §1, and the `Completed` list in `state.md`. A `proposed` or `UNKNOWN -> Open Point` row of `data-model.md` is no longer copied into `design.md`: `Open Points for Review` gets one bullet that asks its question and names the row. `plan.md` is renumbered: §1 `Approach` is `Implementation Approach`, §6 `Risks & Mitigations` is §5 `Delivery Risks & Mitigations`, `Validation Strategy` is §6, `Tasks` is §7 and `History` is §8. `design.md` `Design Risks & Alternatives Considered` is §6, `Open Points for Review` §7 and `History` §8. The `constitution-template.md` heading `Constraints` is now `Repository constraints`. The readers of the moved sections find them by title.
- **The scaffold reads interface contracts from `design/specs.md`; `do-task-brief.sh` finds the plan's Validation section by title (row 179):** `/do-execute-plan --scaffold` takes a declared interface from an `IC-###` entry in `specs.md` §1 (its id in the first column of the index, its component named by a `C#` in the heading or the index row, or by an id on the component's `- **Contracts:**` line in design §5 Components & Boundaries, where a run `IC-003 to IC-006` counts every id in it), and still from an `API / Interface Contracts` section of an older `design.md`. The "interface contracts" gap is reported only when neither document declares any, and a stub's header and the manifest say which document its shape came from. `do-task-brief.sh` finds the `Validation Strategy` rows of the plan by that title under any number, and its `task-not-found` hint and the plan-coverage finding say "Tasks section" and "Validation Strategy row" instead of a section number.
- **The feature page opens on an overview and shows one document at a time (row 179):** `doflow-run render-page` now opens on an overview built from `state.md`: the feature's name (from the first requirement, design, plan or state title) and slug, the stage facts, the documents in chain order with their maturity labels, the `Next steps` and open-items sections as cards (a long card is clamped, with `Show all`), and one card per document with its section, word, table and diagram counts, reading time and the ids it defines per prefix. `state.md` is no longer a document of its own on the page; the rest of it follows the cards. Each document opens on a header band, and the contents list shows one document at a time with the section being read marked. A filter (press `/`) searches sections and ids, and a switch picks light, dark or the system colours, remembered where the browser allows it. An id links to its definition, in the same document when it is defined there and otherwise in the first document that defines it, and hovering one shows a card with its document, status and summary. Status words (such as `Live`, `Superseded`, `Draft`, `In review`, `Approved`) and the values of a column of short repeated words show as labels. A table gets its own frame: it scrolls sideways when wider than the column and then offers `Open full size`. A `History` section starts closed. Diagrams are unchanged. The page is still one self-contained file, shows its content without the filter and switch when script is off, and the `--json` result has the same fields.
- **CLI help budget (feature 151):** the G80 `help` output ceiling rises from 6144 to 6656 bytes to accommodate the two new verb usage lines.
- **Wider worker status in the Console, and log positions in `/api/live`'s `since` (feature 150):** the Console's projection of `worker --action status` now also keeps `deadline`, `childOf`, `process` (`kind`, `code`, `signal`, `at`, `reason`, `groupAlive`, `leftover`) and `cleanup`; pids, process groups, process start times, survivors and zombies are still dropped, and a field an older core does not send reads as null. `/api/live` accepts the log channels, and in `since` and the SSE `id:` a log channel's position is `<ino>:<offset>` instead of `<n>`, used whatever the vector's epoch: on reopen a position at a piece boundary in the window gets one `append` from there, one at the window's end gets nothing, and any other gets a `snapshot`.

### Removed
- **Reviewer separation (row 180, FU-83hwh6):** `review --action check` stops writing `separation` team verdicts. `assertReviewerSeparation`, `NeverReviewOwnCodeError`, the check's caller and the `review-check` wired site are removed, because `independence:<seatId>` (`src/runtime/review/findings.ts`) computes the same predicate and fails the check, where separation was advisory. `core/registry/telemetry.json` keeps `separation`, `review-check` and the four `team_reason` values only that check wrote (`ERR_REVIEWER_SELF_REVIEW`, `no-author`, `no-record`, `no-seat-agent`) in its vocabularies, so stored lines still validate, and lists them in an additive `retiredValues`; guard G82 expects the wired sites minus the retired ones. `doctor`'s `team.wired.review` stays: the pre-check of `review --action start` is still wired.
- **The shipped verdict file and the bench writer (row 175):** `core/registry/advice-verdicts.json`, its evaluator `src/runtime/advice/bench-gate.ts` and `gate-score.ts` (the scoring moved to `src/runtime/advice/replay/score.ts`), the `gate` block of `core/registry/advice.json` (its `illustrative` bar: 30 cases, 0.99 valid share, a quality lower bound above 0, p95 at most 5000 ms, 3000 ms for `rerank`), `bench advice-gate --write` and `--freeze`, the report's "Bench verdicts" list and its `verdicts` key, and their guards and tests. 2.5.0 was the last version that shipped them; the file never held a verdict, so nothing acted on it and nothing needs moving. `claim-support` cannot certify: it is limited to shadow; `instructs-reader` (row 177) is the first kind with its own case source. The core/registry boundary ratchet is 23. Follow-up FU-eddgce is settled as superseded by this row, and FU-j19zh0 is filed for capturing masked state text for the routing kinds so they can be replayed.
- **The worker capability `steering` (row 170):** it recorded only a status (Pi's was `unsupported`, "no worker recipe drives rpc"). `controlChannel` answers the same question with the evidence. 2.5.0 was the last version that read it; see the change above for the one-step fix.
- **The reserved contribution point `control-channel` (row 170):** the grammar is closed and statically checked, so a package declares its channel on the open `worker` point as `worker.controlChannel`, as `structuredOutput.fieldMap` is declared. `doflow package --action points` lists no reserved point.
- **The rerank hook in `retrieve` (row 174):** `retrieve` makes no decision-model call. The hook ran only in shadow and cost seconds per call. The `rerank` kind stays in `core/registry/advice.json`, with an empty `askedBy`, for `bench advice-gate --kind rerank`; its criteria come from the registry only. The `rerank` block of `advise --action report` and the `rerank` key of its `--json` are gone with it.
- **The setting `advice.kinds.rerank`:** 2.5.0 was the last version that read it. Delete the key from `settings.json`; an old key left there is ignored, and `doflow advise` (a line on stderr, or `warnings` in `--json`) and `doflow doctor` name it.
- **The setting `advice.models.rerank`:** 2.5.0 was the last version that read it. Delete the key from `settings.json`; an old key left there is ignored, and `doflow advise` (a line on stderr, or `warnings` in `--json`) and `doflow doctor` name it.
- **The setting `advice.criteria.rerank`:** 2.5.0 was the last version that read it. Delete the key from `settings.json`; the criteria text is the `rerank` entry of `core/registry/advice.json`, and the offline gate reads it from there. An old key left in `settings.json` is ignored, and `doflow advise` (a line on stderr, or `warnings` in `--json`) and `doflow doctor` name it.
- **The kind `followup-triage` and the settings `advice.kinds.followup-triage` and `advice.models.followup-triage`:** 2.5.0 was the last version that read them. Delete both keys from `settings.json`; an old key left there is ignored, and `doflow advise` (a line on stderr, or `warnings` in `--json`) and `doflow doctor` name it. The kind, its section of the `do` skill's `references/advice_calls.md` and its corpus `bench/advice/followup-triage.json` are removed, and `advise --kind followup-triage` is a usage error. Old pick lines of the kind stay in the store, and the report still lists them under their kind.
- **The gate keys `gate.quality.nonInferiorityDelta` and `gate.latency.ratioMax` in `core/registry/advice.json`:** nothing checked them, though they were part of the gate digest. The keys, their validator and their docs are gone; no shipped verdict is affected, as the file holds none.
- **The seven login and catalogue probes and the reserved point `login-recipe` (feature 172):** `src/runtime/worker/probes/index.ts` (`PROBES`, `RELOGIN_HINTS`, `probePi` and its helpers, the credential-file, token-variable and `gh` readings) and the tests of those probes are deleted, and one generic catalogue sync replaces them (`doflow models --action sync` runs each harness's `modelList` and login recipe). The contribution point `login-recipe` is gone from `core/registry/contribution-points.json` (`package --action points` lists two reserved points, not three).
- **Hand-written harness id lists and the codex parser factory (feature 171):** `createCodexExecJsonV1` is deleted (its logic is the codex field map). The literal lists of every harness id in `src/install/targets.ts`, `src/lifecycle/coverage.ts` (`HARNESS_ORDER`), `src/lifecycle/view.ts` (`LIFECYCLE_HARNESSES`) and `src/runtime/worker/probes/index.ts` (`HARNESS_BINARIES`) are now derived from the registry. The exported names stay.
- **`src/runtime/team/envelope.ts` (FU-qfxtv8):** the task brief and hand-back validators, `quarantineInput` and `formatTaskBriefPrompt` had no caller outside their own tests; `doctor` loaded the module only to keep it reachable. The module is removed and its two live types (`AgentRole`, `TaskOutcome`) live in `team/admission.ts`. No command, setting or output changes.
- **Console remote access by launch link:** the 72-hour phone session, its launch-code exchange in remote mode and the requirement for your own certificate are gone; `--listen-address` with `--tls-cert` and `--tls-key` still works but pairs devices like `--lan`. The error code `phone-scope` stays for a refused device route, with new copy.
- **The flat feature-folder layout:** a `requirement.md` or `design.md` directly in a feature folder is no longer read by the path resolver, the pre-implementation gate, the context pointer, `context-pack`, `review-pack`, the scaffold or the roadmap; 2.5.0 was the last version that read it. Move `requirement.md` to `intention/` and `design.md` (and `specs.md`, `data-model.md`) to `design/`.
- **`plan/plan.md` and `planning/plan.md`:** a plan in a `plan/` or `planning/` subfolder is no longer read by the same readers; 2.5.0 was the last version that read it. Move the plan to `plan.md` at the feature root.
- **`decision-model.json`:** 2.5.0 was the last version that read it (2.0.0 said it stays readable through 2.x). Set `advice.*` in `settings.json` (`doflow advise --action configure`). `doflow config list` no longer names the file and the doctor no longer suggests writing it.
- **The one-line `prune` files:** 2.5.0 was the last version that read them. Set `storage.prune` in `settings.json` (`doflow config set`).
- **The `failures/off` sentinel:** 2.5.0 was the last version that read it. Set `failure.capture` (`doflow failure --action capture --set off`, or the environment). Failure capture is on again for anyone who switched it off only by a `failures/off` file; set `failure.capture` to `off` to keep it off.
- **The backup read root `<scope>/.claude/backups`:** 2.5.0 was the last version that read it. `list-backups` and `rollback` read only `<scope>/.doflow/backups`; move a backup you still need into that folder.
- **The restore of a 1.19 or earlier backup:** 2.5.0 was the last version that restored one. A 1.19 backup (a `tar.gz` or copy tree per tool) is still listed and counted by `--prune`, but `rollback` refuses it. To restore one, use DoFlow 2.5.0.
- **The `mcp_servers` and `managed_resources` manifest keys of DoFlow 1.18.0 and earlier:** the keys of `.install-manifest.json` are no longer read; 2.5.0 was the last version that read them. They are ignored and the MCP entries in your files are left as they are, yours included.
- **The `kiro:mcp:<id>` ledger row and the copilot registration row of DoFlow 1.18.0 and earlier:** no longer read; 2.5.0 was the last version that read them. A row of that kind is ignored and the MCP entries in your files are left as they are.
- **The importer of the old `~/.claude/.install-manifest.json`:** removed; nothing called it, and 2.5.0 was the last version that held it. Nothing to do.
- **The pre-bash-guard hook strip:** `update` no longer removes the `pre-bash-guard` hook entry (Claude, Codex) or script that 2.0.0 stopped shipping; 2.5.0 was the last version that did. If one is still in `~/.claude/settings.json` or the Codex hooks file, delete it by hand.
- **The pre-078 compact summary:** `projects/<hash>/last-compact-summary.md` is no longer adopted as a session summary; 2.5.0 was the last version that read it. Delete the file; the next compaction writes `summaries/<hash>/local/main/summary.md`.
- **The pre-row-135 pointer file:** `.doflow/state/feature.json` is no longer reported as "not migrated"; 2.5.0 was the last version that read it. Delete the file; the feature pointer is rebuilt from the branch.
- **The rollback sentinel:** `.doflow/state/rollback.json` no longer forces the `baseline` profile (`checkRollbackState` is removed), and `doctor` no longer prints a `rollback` line or carries `rolloutProfile.rollback` in `--json`; 2.5.0 was the last version that read it. Nothing in DoFlow wrote the file (`tripRollback` had no caller), so only a hand-written `rollback.json` is affected: it is now ignored. To force the baseline, set `DOFLOW_ROLLOUT_PROFILE=baseline` or `rollout.profile` to `baseline`. `circuit-breaker.json` was never read; only the uncalled failure recorder (`recordProviderFailure`) touched it, and that dead code is removed.
- **Dead code with no caller (no command, setting or output changes):** the graph retrieval ablation bench and the knowledge-graph modules only it reached (`gp3-gate`, `rtk-compress`, `graph-fallback`, `graph-adapter`), `CanarySampler`, the guidance ablation masking and trial engine (`maskGuidance`, `runAblationTrial`; the rule ledger and `getAblationCandidates` stay), the `mcpAdoptable` plumbing, the `legacy: false` field of MCP ownership rows, the unused fields of the `gemini` retired record, the project layer of the legacy-settings mechanism (only the user-layer `autopilot/off` entry is left), `remainderBits` in the Console QR encoder, the unused `parseBody` export, and the temporary Windows probe workflow (issue 11, closed 2026-10-27).

### Fixed
- **Follow-up fixes after row 167 (FU-0yakav, FU-rfbjrm, FU-d8dmwp, FU-6mn6nn, FU-vhknfs, FU-pwmz35, FU-wk7dk8, FU-az339n, FU-c3tats):** a terminal close or gate decision on a feature run clears the feature pointer in every checkout that names it, not only the caller's; a `doflow verify` check runs in its own process group behind a small guard process, so a contract timeout, or an INT, TERM or HUP sent to doflow, kills the check's whole group (about 28 ms more per check; a grandchild that leaves the group is not reached; unchanged on Windows); a framed headless worker prompt keeps `<role>` first and takes the delivered ContextPack as one `<context>` block right after it (an unframed prompt keeps the old order); `advise` reads settings from the checkout's own layer (found by `git rev-parse --show-toplevel`, so a subdirectory works and a linked worktree's own `.doflow/settings.json` wins) and keys its stores to the main checkout; `doflow worker` help lists `conform`; `npm test` and `npm run test:fast` refuse to start, with one line naming the path, when the temp directory or an ancestor holds a `.doflow` folder; the Console shows copilot's not-startable reason (its text was over the Console's 300-character cap) and a replayed started session, send, steer or session-stop answers `outcome: replayed`; copilot (`--reasoning-effort`) and antigravity (`--effort`) open `worker.effort` from their recorded `--help` (2026-11-20); each bridge spawn in the fault-taxonomy hook test is bounded and fails with its stderr. Test-only: the claim-support stalled-model, supervisor-channel SIGKILL and dispatch-loop-step effort tests are robust under load, and G80's exit assertion prints the verb's output.
- **A waited command no longer waits for a shadow call (row 174):** a shadow decision-model call kept `classify`, `claim --action link`, `review --action start` and `retrieve` alive until the model replied or the budget ended. Against a model that never finishes its reply, the median time of each (n = 3 runs per cell, kind off / kind in shadow, before then after): `classify` 87 / 15123 ms then 87 / 89, `claim --action link` 233 / 5171 then 133 / 137, `review --action start` 235 / 15230 then 183 / 220, `retrieve` 120 / 5125 then 101 / 112 (the `retrieve` call has since been removed). `review start` no longer re-reads HEAD after a shadow result.
- **`advise --kind <kind>` without `--static` made no call and recorded a `config-invalid` miss (row 174):** an empty static answer was passed to the client, which refused it. A missing `--static` is now no static answer.
- **A Pi worker run reports what Pi's stream says (row 168, pi 1.5.2):** the `pi-json-v1` parser now reads tokens and cost from the stream's assistant messages: tokens are `input + output` per message (never Pi's `totalTokens`, which adds cache reads and writes), an all-zero usage is read as not reported, and tokens are all or nothing (one assistant message with no count makes the run's tokens `null`, except a count-less `error` or `aborted` message, which is skipped); the cost follows the same rule on its own field, and a figure beyond a safe integer or a finite sum is `null`. A last message with `stopReason: length` is a `failure` with reason `length` instead of `unparsed`. The Pi main-session recipe passes `--no-approve`, so a headless run loads no unapproved project code. Pi's `resume`, `persistentSession` and `steering` are recorded `unsupported` for the headless mode DoFlow drives, with the installed docs as evidence, and the registry's Pi evidence text names the Pi version it was taken on (the 2026-11-07 live runs read 1.5.0, not 1.4.0). Pi's login is read by a login recipe in its descriptor (feature 172): the probe this row added, with its `loginCheck` field, is replaced. The Pi one-shot recipe does not yet pass `--no-approve`: its live-run records pin the argv.
- **The main session's observed model is no longer a subagent's (FU-v8reh7):** Claude Code runs `SessionStart` (source `compact`) under the parent's session id, with the subagent's model and no `agent_id`, when an in-session subagent compacts, and the hook took that model as the main session's (`primary --action observed` and the Console showed it; `primary --action resolve` could confirm it). A hook payload with an `agent_id` (a Codex or Claude subagent) now records no model; a compaction is recorded as `SessionStart:compact`, never replaces a record from another event, and neither confirms nor contradicts (`resolve` reason `unattributed-observation`) nor names a session's model in `observed`. A record already wrong on disk is left as it is and is replaced by the session's next start or resume. The `observed` text form now labels a session's `captured_at` `context-captured` instead of `started`: a compaction rewrites it, so it is not the session's start (the JSON key is now `contextCapturedAt`, as in Changed).
- **`doflow ui` finds the Console in a development checkout:** the launcher now tries `<core>/console` after the core sibling and the project `node_modules` copy (accepted only when its `package.json` is named `@khoavu882/doflow-ui`), so a core linked to a checkout no longer answers "the Console is not installed"; an installed Console still wins.
- **The run lock no longer lets a claim, a lock or a leftover be taken from a live run:** an orphan claim on a stale lock plus three runs could give two holders, a claimant stalled past 30 s lost its claim and a stalled release, takeover or checkpoint acted on another run's lock, and claims and aside files left by a crash were never swept. A claim, lock or aside file is now moved to a unique name, read again there and deleted only when it is the one judged or the remover's own (otherwise linked back, never overwritten); a live claimant on this host keeps its claim at any age; a checkpoint renews through the file it read; the sweep removes orphan claims with no lock and aside files, both this version's and the v2.5.0 shape, older than ten minutes. A claim whose live owner cannot be told from a reused pid (no recorded start time, or a platform where start times are not stable) is orphan after ten minutes, not kept for ever.
- **`orchestrate --action close` and `annotate` find the run `list` prints by its task id:** a run whose task id differs from its folder (`000-maint-runtime-a` under `maint-runtime-a`) answered "No workflow run for task" unless `--slug` was also given; `close` and `annotate` now look across feature folders as `status` and `timeline` do. An id held by two features, or by a flat run and a feature folder, is refused with each `--slug` to pass; a run of another feature than the checkout's branch is refused with the `--slug` to pass (`CLOSED` is terminal); the answer names the feature (`Feature: <slug>`, `featureSlug` in `--json`).
- **`doflow tools` runs an interpreter, a wrapper or an installer's code-running subcommand only as `--version`:** an interpreter in any spelling (`python3.13t`, `pypy3`, `nodejs`, `ruby3.2`, `perl5.34`, `bun`, `awk`) given anything (`-Ic`, `--eval=...`, `--import=data:...`, `-m timeit`, a script), and `npx`, `bunx`, `pnpm`, `yarn`, `deno`, `php`, `lua`, `osascript`, `nice`, `nohup`, `xargs`, `time`, `command`, `exec`, `timeout`, `arch` or `xcrun` with any argument, passed the registry check and ran as an install, update, uninstall or status step; they are now `--version`-only. A known installer runs only its listed subcommands (`npm exec`, `npm x`, `uv run`, `brew ruby`, `pipx run`, `cargo run` are refused).
- **`doflow verify` targeted tier on Node 24:** the tier ran the guards as `node --test … test/guards/`. Node 24 reads a directory argument as one module path, so the tier failed there with `Cannot find module` while the full suite passed. It now passes the glob `test/guards/**/*.test.{js,mjs,cjs,ts}`, which Node 24 and Node 26 both expand, and a test runs that argument with the real runner.
- **Lifecycle verbs start faster in a repository:** `do-git-state.sh` asked the path resolver for the repository root on every call, about 200 ms of a 340 ms run; inside a repository it now asks git, which names the same root, and calls the resolver only outside one. Every mode prints the same JSON as before (compared for `--lifecycle`, `--state`, `--next-version`, `--fingerprint` and `--propagation-targets`, in and outside a repository). Measured on this machine: `--lifecycle` 340 ms to 140 ms.
- **A line break in a C4 label is kept:** `\n` inside a quoted PlantUML label is a line break in the Mermaid projection (`<br/>`) and in the draw.io draft; before, the backslash was dropped and the label read `Ordern API`. A backslash before any other character than a quote or a backslash is kept too, so `C:\temp` stays as written; in the Mermaid projection a kept backslash is written as the entity `#92;`, because Mermaid reads a written `\n` as a line break and `C:\\new` would break there, and a written `#` as `#35;`, because Mermaid reads `#123;` as an entity. A diagram block already written into a document keeps its old text until `render-puml` runs again (a block counts as current while its source is unchanged).
- **`render-page` reads a long run of blank lines in a list item once:** 40,000 blank lines inside one item took 2.4 s and now take 8 ms; the time grew with the square of the run.
- **Console, runs view:** a run that turns stale by age while no poll is landing now moves to the Stale count on the next one-second tick, where it waited for the next poll before. On a run's timeline the `now HH:MM` label follows the clock each tick; it used to wait until the line had moved a pixel, so it could show the last minute.
- **`doflow tools` usage errors:** a usage error of this verb no longer prints `Some native resources may be partially applied`; the verb touches no native resources. The help text no longer lists tool ids by hand.
- **`doflow tools --action install` for a tool whose installer is missing** says `missing installer: needs <installer> on PATH; see <page>` instead of offering a command that cannot run. Before, `rtk` offered `cargo install` on a machine without `cargo`.
- **`doflow tools --action update` and `--action uninstall`** with the installer of a tool missing (`cargo` for `rtk`, say) now say `missing installer: needs <installer> on PATH; see <page>` and exit 0 as a skipped result, where they failed with ENOENT and exit 1.
- **`doflow doctor`** judged `mermaid-cli` by a binary named `mermaid-cli`; it now checks `mmdc`, the binary the tool installs.
- **`doflow <verb> --help`:** a runtime verb's help flag prints that verb's own entry, its `--action` values and the flag entries that name it. Before, it printed the installer's global help. Shell-only helper verbs (`paths`, `render-*`, and the like) have no entry and still get the global help.
- **Console home:** the Running tile counts only runs that are still updating. Runs silent for over a day are shown as a stale count beside it and keep their Stale badge in the list.
- **`render-page`:** block nesting deeper than 64 levels is written as plain preformatted text. Before, thousands of nested quote or list levels overflowed the stack and the page was not written.
- **`render-diagrams --artifact`** resolves a repository-relative path under the checkout that holds the feature folder, so it works from a linked worktree.
- **Workflow orchestrator:** a program node status outside `pending`, `completed`, `skipped`, `approved`, `rejected` is refused on write.
- **`render-diagrams` and `render-puml` in a linked worktree:** both read the feature folder from the checkout that holds `agent-docs` (the resolver's `feature_root`), as `render-audit` and `render-page` do. Before, a worktree without its own `agent-docs` reported no documents.
- **Feature pointer (FU-j1p9x6):** a feature run rejected at a gate now clears the checkout's feature pointer, as a completed or closed one does. Before, a rejected feature stayed the checkout's current feature.
- **Several projects at once:** the lock beside a settings file (any layer, for example `config set --layer user`) is reclaimed when it is older than ten minutes, or, for a lock written on this host, when its owner process is gone (a pid reused by another process counts as gone on macOS only); before, a lock left by a crashed writer blocked every project until removed by hand. The upkeep roots index is rewritten and appended to under one lock, so a registration during a rewrite is not lost, and a stale upkeep lock directory is now moved aside and checked again before it is deleted. On macOS the run lock also compares the holder's process start time, so a reused pid does not hold it for the ten-minute expiry. Not changed: the `sessions.log` trim can still drop a line appended at the same moment.
- **Worker run store (FU-ps5755, first half):** `transition()` now refuses to move a run's phase backwards (`starting`, `running`, `cancelling`, `ended` in order), so an ended run cannot be reopened by a caller's mistake.
- **Team pre-check verdict at `doflow review start` (FU-mg747c):** the advisory `team.verdict` line with rule `pre-check` was `refused` on every start, because it required a `.doflow/state/team/pre-checks/<task>.json` record that no command writes. The verdict now uses the verify-record reasons the start already computed, together with the readiness record, so it is `admitted` when the task is READY and the verification precondition holds, and `refused` with the count of unmet items otherwise. The file is no longer read. `review start`'s own exit code and output are unchanged.
- **Concurrency leftovers (FU-w9j11f):** the semantic index lock (`operation.lock`) judges its owner by one rule: dead only when written on this host and `kill(pid, 0)` answers ESRCH, anything else (EPERM, another host, an unreadable record) is reclaimed only once it is 10 minutes old (as is a lock whose live owner holds it that long, so a holder suspended past 10 minutes can lose the lock), and a stale lock is removed by move-aside and a re-check, so a lock another process made meanwhile stays; the 10 s quiet hold after a slot lock reclaim (kept: an older runtime's pending move is not covered by the current re-checked move) now says on stderr what it waits for; intake run ids carry 48 random bits (`run-<UTC>-<12 hex>`) instead of 16, and ids already written still read. Documented, not changed: a task's flat and slug-namespaced records are two scopes a list never merges, and what the locks assume (one machine, a local file system) is in `docs/reference.md`.
- **Console v1 cleanup, leaf routes module, and review follow-ups (feature 153):** extracted URL grammar and routing to leaf module `console/web/routes.js` breaking circular dependencies; fixed live store reconnect to reset retry count on connection open (`FU-314stt`); bounded polling watchdog with a 15 s race (`FU-akwsy0`); triggered worker-tabs result and process refresh on polling intervals (`FU-2739jm`); handled Windows leftover liveness checks and transcript 404 in worker tabs (`FU-h3zwfh`); expanded probe coverage for `promises.copyFile` and `openAsBlob` in test helpers (`FU-5jh974`); ensured worker CLI verbs emit IC-002 usage shape on invalid slug (`FU-y4twyt`); atomic lockdir reclamation in `with_file_lock` hook (`FU-0d0ak1`); updated mask rule 17 to mask username under home prefixes (`FU-1n0286`); joined cut runs before masking in project and live projections (`FU-zhwrsy`); and settled 14 open follow-ups.
- **Another user's Linux home is masked (feature 150 review R-1, DEC-012):** the masking rule for another user's home directory, used on every body-masked output (worker logs, transcripts, verb bodies, reports), now covers `/home/<name>` as it covered `/Users/<name>`: the name becomes `<masked>` and the prefix is kept. `runner` is not masked under either prefix (the CI runner account) and `Shared` is not masked under `/Users`; the running user's own home still reads `~`. Worker output is masked line by line before it is written, so a 32 KiB page cut through a line can no longer carry such a path to the Console unmasked. Output written before this change keeps any `/home/<name>` it holds until retention prunes it.
- **Console live view, Sessions focus and inspector fixes from the browser review (feature 149):** `/api/live` now sends its 15 s keepalive as a named `keepalive` event (`data: {}`, no `id:`) instead of an SSE comment the page could not see, and the page closes a stream that has sent no message or keepalive for 30 s (`closed`, code `silent`), so a server frozen with the socket open turns the pill to Polling instead of staying Live; when the polled GET then never answers, the view is stale as soon as that silent stream closes, 30 s after the page last heard from the server (FU-mnes07). In Sessions, opening a lane as a drawer or sheet leaves the focus on the inspector's close button instead of pulling it back to the lane, and Escape on a lane closes the panel with the focus still on that lane (FU-n5a22a). While a panel is open the inspector is named by its title and the panel's heading (`aria-labelledby`) in every mode, instead of always "Details" (FU-h7e7dx). The Run, Tasks and Sessions panels lost their own close buttons, so the inspector's close button is the only one (FU-a0n90q). Fleet's `/api/stream` is unchanged.
- **A started session's liveness on Linux reads a process whose main thread exited (2.5.0 CI):** a process of this user whose `/proc/<pid>/stat` shows Z or X and that denies its environment (EACCES, or ESRCH on some kernels) made every started-session liveness reading unknown, so a dead run was refused `checkout-busy-unknown`. Such an entry is now skipped only when `/proc/<pid>/status` shows one thread (a zombie, which names no run); with more threads it is read through a live thread under `/proc/<pid>/task/`, and the reading stays unknown when none reads, so a busy run is never read as dead.
- **A process the kernel will not let us inspect no longer blocks a started session on Linux (2.5.0 CI):** a live process of this user whose `/proc/<pid>/environ` answers EACCES made `start-session` refuse `checkout-busy-unknown` for every user running one. Two mechanisms are known and the rule covers both, and any other, on purpose: a process that set itself non-dumpable (`ssh-agent`, `gpg-agent`) or runs a setuid binary has root-owned `/proc` files, and a process that holds more privilege than we do (a capability superset, such as `systemd --user` on a CI runner; also an LSM denial) has files of ours that fail the ptrace access check. An entry of this user whose environ answers EACCES is now skipped when its cmdline reads, is non-empty and no argv element has a harness binary from `core/registry/harnesses.json` as its basename (`node .../claude` and `timeout 30 claude` count); an unreadable cmdline or registry, an empty argv or a harness binary leaves the reading unknown. Trade-off: a privileged non-harness child of a harness (a file-capability binary run as a tool) is skipped too, which can read a run as dead while that child runs; a harness itself never gains privilege. A `checkout-busy-unknown` refusal names the process-table blocker in its message and in `current.unreadable` (`reason`, `pid`, `file`, `errno`, and the `state`, `threads` and `command` when read).
- **`doflow verify` kills a check's group on a signal that arrives as the check starts (2.5.0 CI):** the guard a check runs under started the check before it registered its INT, TERM and HUP handlers, so a signal landing in between ended the guard and left the check's group running. The handlers are now in place before the check starts.
- **A tool status probe is ended on a signal that arrives as it starts (2.5.0 CI):** `doflow tools` watched a probe for SIGINT and SIGTERM only after spawning it, so a signal landing in between ended DoFlow and left the probe running. The probe is now watched before it is spawned.
- **Long release notes are shortened to fit GitHub's limit:** a GitHub Release body is refused over 125,000 characters, and this section alone was 140,549. `npm run release-notes` now keeps every heading and each entry's first line when the section is over 120,000, ends with a link to the full section, and preflight's `release-notes-size` check fails before a tag if the body is still too long.

## [2.4.0] - 2026-11-08

### Added
- **`doflow events --follow` (feature 149):** a read-only verb that prints the live sections of the read verbs as NDJSON envelopes `{v: 1, ch, id, type, at, data}` on stdout, in two forms: `--channels <channel>[,<channel>...]` until SIGINT or SIGTERM, and `--control stdin`, which follows the channels that `sub` and `unsub` lines name until stdin ends. The channels are `now` (`orchestrate --action list`, `primary --action observed`, `slot --action peek`, `roadmap --action status`), `run:<slug>:<taskId>` (`orchestrate --action status` and `--action timeline`), `tasks:<slug>` (`task-attempt --action inspect` and `worker --action status` for at most 16 active attempts) and `worker:<runId>` (`worker --action status`). Each section is the exit code and `--json` output of the verb, computed in-process; a channel's first frame is a `snapshot` and each later `patch` carries only the sections that changed. A watched directory change or the 1 s pass recomputes a section, sections derived from the clock or a process are recomputed every 5 s, and everything every 30 s. String values are masked before printing and no line is longer than 262144 bytes. Worker output, transcript, follow-up, advice and Fleet channels are refused, as are more than 64 channels (exit 2). The verb takes no lock, writes no telemetry and runs no upkeep (`events` is in `NO_UPKEEP`). From a terminal, run `doflow events` directly, not through `doflow-run`, which holds a verb's stderr until it exits.
- **`GET /api/live` in the Console (feature 149):** one SSE stream per page carrying 1 to 8 channels (`?ch=now,run:<slug>:<taskId>,...`), resumable with `since` or `Last-Event-ID` (`<epoch>/<ch>=<n>,...`). The server runs one `events --follow --control stdin` child per Console, started when the first live channel is needed and ended (stdin end, SIGTERM, SIGKILL after 1 s) when the last `/api/live` connection closes; channels are added and dropped with `sub` and `unsub` lines. An unexpected exit sends `error` `events-down` on every live channel and restarts the child after 1 s, 2 s, 5 s, then every 30 s, the step going back to 1 s once a child has run for 60 s. Each channel's state is built by the same code as the matching GET reply. A channel whose queue would pass 524288 bytes gets `error` `queue-full` and then a fresh `snapshot`; a connection over 1048576 bytes queued, or 60 s without `drain`, is closed; a message over 262144 bytes is sent as `reset` `frame-cap`. A bad query is 400 `usage`, a session over the stream cap 429 `stream-limit`, and a core without the verb 503 `live-unavailable` (the Console keeps polling and does not refuse to start). A remote phone session cannot open it (403 `phone-scope`).
- **Live Now, Run, Tasks and Sessions views with a Polling fallback (feature 149):** these four views read the page's one live connection after a first GET, and make no GET on a timer while it is up. When the stream is refused, unsupported (old core, or no `EventSource`) or closed, or a channel sends `error`, `reset` or `gone`, the view polls its GET at its earlier interval (Now 5 s, Run and Tasks 3 s, Sessions 10 s), the header pill reads `Polling`, and a notice says "Push unavailable; polling every N seconds."; it says "Push restored." when the stream is back. The page reopens the stream after 30 s (refused, unsupported, or three reconnect errors in a row) or 5 s (closed). A hidden tab or a pause closes the stream, and it reopens with `since`. Live data is stale when data had arrived and the connection has not been open for 20 s. Fleet keeps its own `/api/stream`. The event-to-pixel latency is not measured yet, and the live path has not been run on Windows.
- **Console shell with rail and inspector (feature 149):** a rail with Now, Sessions, Workflows and Fleet, the canvas, and one inspector for the run rail detail, the task detail, the Sessions lane panel and the Fleet agent panel. The inspector is a docked column at 1280 px and wider, a drawer over the canvas from 768 to 1279 px and a bottom sheet below 768 px; as drawer or sheet it is a modal dialog that Escape closes and that returns focus to the control that opened it. The canvas does not reflow when it opens. The browser review (360, 768, 1280 and 1920 px, both themes, reduced motion) is still to be done by a person.
- **Hash permalinks for selections (feature 149):** `#/run/<slug>/<taskId>/stage/<id>`, `#/run/<slug>/<taskId>/gate/<id>`, `#/run/<slug>/<taskId>/tasks/<task>` and `#/sessions/<lane>` (hook, launched, lock, worker and run lanes) open the view with that item selected. A segment that fails its pattern is the not-found view and makes no fetch; a lane with a part missing in its records gets no link.
- **Command palette (feature 149):** Ctrl K or Cmd K opens a modal list of screens, runs, session lanes and Fleet projects the page has already loaded, matched case-insensitively on label and hint, at most 50. A choice only changes `location.hash`; the palette makes no request.
- **Motion primitives (feature 149):** duration tokens (`--motion-*` in `tokens.css`) and keyframes that animate only transform, opacity and SVG stroke. An infinite loop runs only on the one element a view marks `data-loop="on"` (for example the awaiting gate's pulse); every other element shows a still variant. Reduced motion sets every duration to 0 ms and stops every animation, and stale data stops every animation in the canvas and the inspector.

### Changed
- **One stream cap of 4 per session, shared by `/api/stream` and `/api/live` (feature 149, DEC-031):** the Console counts both stream routes against one per-session cap, `MAX_STREAMS_PER_SESSION = 4` (previously 2, for `/api/stream` alone). The fifth stream of a session gets 429 `stream-limit` as JSON before any stream header, and a closed stream frees its slot.

## [2.3.0] - 2026-11-07

### Added
- **Pi is a supported read-only headless worker (feature 148, FU-q7vcbt):** two recorded live runs on 2026-11-07 (pi 1.4.0, model `openai/gpt-6.1-terra`, which the stream reports) ended `success` with a clean worktree, so `runnableProbe`, `oneShot`, `structuredOutput`, `readOnly` and `spawnDenial` are `supported` for pi again, citing `core/worker-evidence/pi/2026-11-07-live-run-read-only.json` and `...-spawn.json`. The recipe's `--tools read,grep,find,ls` allowlist plus `--no-extensions --no-mcp` leave the model only the readers; in the runs the tool starts were `ls` and `find`, and the worker said it had no write, shell or sub-agent tool. The model was pinned for the runs by a PATH wrapper, since a manual worker run takes no `workers.models` binding. Pi's cli-check is now one record made with the current `checks.json`. With `harness.pin` null the agentic bench would see five qualifying harnesses; it stays pinned to codex.
- **Copilot is a supported read-only headless worker (feature 147, FU-nf28a5):** the copilot `readOnly` recipe now passes `--available-tools view glob grep`, so the model gets only the readers; `--deny-tool write`, `--deny-tool shell` and `--excluded-tools task` stay as a second layer. Two recorded live runs on 2026-11-07 (Copilot CLI 1.0.105, auto-picked models) ended `success` with a clean worktree, so `runnableProbe`, `oneShot`, `structuredOutput`, `readOnly` and `spawnDenial` are `supported` again, citing `core/worker-evidence/copilot/2026-11-07-live-run-read-only.json` and `...-spawn.json`. The model claimed in the write run that it had created the file while the tree stayed clean, so the evidence is the tool starts and the tree, not the reply. The four user MCP servers still connect in the stream; no MCP tool was called. Copilot's cli-check records are now one file made with the extended `checks.json`. With `harness.pin` null the agentic bench would see four qualifying harnesses; it stays pinned to codex.
- **`--model` is a supported worker recipe for claude, copilot, pi, opencode and kiro (feature 146, FU-dd64sy):** a free `help-model` check in each harness's `checks.json` read the flag from `--help` (claude 2.1.311, copilot 1.0.105, pi 1.4.0, opencode v2.2.5, kiro-cli 3.1.0) and is recorded in `core/worker-evidence/<harness>/2026-11-07-cli-check-model.json`. A model bound in `workers.models` for these harnesses is now passed as `--model <id>`, so a live run can pin a cheap model instead of the harness default. Whether a given id is accepted is not checked. Antigravity's entry stays `unknown`.
- **Kiro is a supported read-only headless worker (feature 145, FU-nbb66n):** two recorded live runs on 2026-11-07 (kiro-cli 3.1.0, model `claude-haiku-5.5` pinned through the scratch project's `.kiro/settings/cli.json`, as the stream's `currentValue` reports) ended `success` with a clean worktree, so `runnableProbe`, `oneShot`, `structuredOutput`, `readOnly` and `spawnDenial` are `supported` for kiro again, citing `core/worker-evidence/kiro/2026-11-07-live-run-read-only.json` and `...-spawn.json` (the earlier violated record is replaced). In both runs the model said it had no such tool, so they show the tool list and not a blocked call. The worker needs the `doflow-worker-ro` agent that `doflow install` writes for kiro. The agentic bench stays pinned to `codex`; with the pin null three harnesses qualify (codex, opencode, kiro).

### Fixed
- **The Kiro read-only worker agent no longer triggers kiro-cli's agent-file upgrade (FU-mnfejq):** `core/harnesses/kiro/agents/doflow-worker-ro.json` carried the legacy `allowedTools` key, so kiro-cli 3.1.0 rewrote the file on its first run (it added `permissions.rules` and `kiroUpgrade` and left a `.bak`), and the worker's read-only check read that as a violation. The agent now declares `tools: ["read"]` and `permissions.rules` with `fs_read` allowed, and kiro-cli leaves it untouched (reproduced with a trivial prompt on kiro-cli 3.1.0 before and after). Three manual headless probes with the new file (a write, a sub-agent hand-off and a shell command, on kiro-cli 3.1.0) left the working tree clean; in each the model said it had no such tool, so this shows the tool list, not a blocked call.

### Changed
- **Documentation site cut from 13 pages to 5, organised by the problems DoFlow solves (feature 144):** Home (`index.md`), Setup (the old Quickstart folded into `setup.md#quick-start`), Guide, How DoFlow works and Reference (the old Settings page is now the `Settings keys` section of `reference.md`, and the `settings-keys` generated block moved with it). `overview.md`, `quickstart.md` and `settings.md` are gone, so their old site URLs no longer redirect. The four contract specs moved out of the site to `specs/`; the guards that read them (context modes, operating modes, candidate-evidence boundary, telemetry), the command-verb check and the hidden-Unicode scan follow them there. The nav has three categories instead of five.

## [2.2.0] - 2026-11-07

### Added
- **`team.enforcement` setting and `team.verdict` telemetry (feature 143):** `team.enforcement` (`block` or `advisory`, default `advisory`) decides whether dispatch admission skips a task the team admission controller refuses; in `advisory` the verdict is only recorded as a `team.verdict` telemetry line, and review verbs always record only. `doflow doctor`'s Agent Teams section now shows `enforcement` and `wired`, and no longer shows `activeClaimsCount`.
- **Worker output parsers and per-harness support table (feature 142):** `src/runtime/worker/parsers/` gains parsers for claude (`claude-stream-json-v1`), opencode (`opencode-run-json-v1`), copilot (`copilot-json-v1`), kiro (`kiro-stream-json-v1`) and pi (`pi-json-v1`), each with a recipe and a free flag check in `core/worker-evidence/<harness>/`, and a read-only `doflow-worker-ro` agent for opencode and kiro. After two live runs on 2026-11-07 (opencode v2.2.5, model `opencode/deepseek-v4.1-flash-free`, stream cost 0), opencode is supported for `runnableProbe`, `oneShot`, `structuredOutput`, `readOnly` and `spawnDenial`; the opencode worker needs that agent installed (`doflow install` for opencode). What the opencode records show: a clean worktree and a success report after one request to write and one to hand off to a sub-agent, where the model said it had no such tool. The streams show the model declining, not a tool call being blocked. The mechanism is the shipped agent's deny permissions for `edit`, `shell` and `subagent`, as `opencode debug agents` resolved them on 2026-11-07 (not stored as a record); `*` stays `allow`, so MCP and webfetch tools are not denied. claude, copilot, pi and kiro stay `unknown` (claude stopped on a usage limit, copilot's write attempt ended `denied`, pi had no live run, kiro's read-only check was violated), and antigravity is excluded (FU-h1pcpq). Dispatch policy and ladder order are unchanged. The agentic bench (`bench/agentic/config.json`) now sets `harness.pin` to `codex`: opencode also qualifies for `worker.readOnly` now, and with the pin null `execute` would stop with `harness-ambiguous` instead of selecting codex; an iteration captured before the pin was set has a different capture digest from a new one. See "External worker support by harness" in the reference.

## [2.1.0] - 2026-11-07

### Added
- **Decision-model report and evidence path (feature 141):** `doflow advise --action report [--kind <id>] [--json] [-g]` prints, from the last 90 days of advice records, picks, misses by reason, agreement with the static answer and with recorded outcomes, and p50, p90 and p95 call time, each with its n, and a line that the records come from one project. It makes no model call and writes nothing. `npm run bench -- advice-gate --kind <id> [--arm choice|ladder|both] [--model <name>] [--write] [--freeze] [--json]` scores a kind's heldout cases into a gate verdict (valid share, quality difference against the static answer with a 95% interval, p50 and p95 latency), counting a case with no valid answer as the static answer. The advice corpus moves to format 2 (`schemaVersion` 2, `corpusVersion`, and a `staticPick` and an `origin` of `synthetic` or `consented` per case; no case is copied from user state). `core/registry/advice-verdicts.json` ships with no verdict, and the `gate` block of `core/registry/advice.json` holds the pass-bar numbers, which are illustrative values taken from the paper arXiv 2610.34816 and tunable there.
- **Two kinds that only record (feature 141):** `rerank` makes `retrieve` record a model order beside the first-stage order, with a choice arm (one question over up to 16 labelled candidates) and a per-candidate score-ladder arm; `claim-support` makes `claim --action link` record the model's support probability beside the recorded relation. Both are shadow only and off until set through `advice.kinds.rerank` and `advice.kinds.claim-support` (with `advice.models.*`); a value of `act` is accepted and held at shadow with a warning. `advice.criteria.rerank` lets a person replace the rerank criteria in the settings file (5 or 6 lines, at most 1536 bytes, only a 12-hex digest is recorded; `config set` refuses it). On one machine with `clef-flash` (20 distinct queries per cell, 16 candidates, 120 of 120 replies valid) the cold p95 latency was 4.5 to 11.6 s for the choice arm and 12.8 to 21.7 s for the ladder arm, so with the 5 s shadow budget many calls end as timeout misses on that machine, and an opted-in `retrieve` or `claim --action link` can stay alive up to the budget after printing. No saving in cost or latency is claimed.

### Changed
- **`review --action start` records one advice line when its kind is set (feature 141):** with `advice.kinds.review-depth` set to `shadow`, or to `act` that fell back to shadow, the model is asked in a detached call and one pick or miss line is appended to the advice record. The verb still writes no review record and no telemetry line, and with the kind unset it records nothing, as before.
- **`act` is reachable only with a passing verdict (feature 141):** a kind set to `act` acts only when `core/registry/advice-verdicts.json` holds a verdict for that kind and model whose pass-bar numbers and corpus digest match the current ones (and, for `rerank`, whose arm and criteria digest match). The shipped file holds none, so every kind still runs as shadow when set to `act`, and no default changed. The evaluator reads only that shipped file, never a file in a project.
- **Codex `usage limit` quota signal is verified from a real transcript (FU-2hfj0d):** `core/worker-evidence/codex/2026-11-05-quota-transcript.json` records one masked usage-limit event taken from a Codex session rollout log (not `codex exec --json` output; the file states the shape difference). `quotaSignals.signals` is now `["usage limit"]` at `basis: transcript`; `rate limit`, `quota exceeded`, `too many requests` and `resource_exhausted` moved to the new optional `unverifiedSignals` list and still report `basis: unverified`. Fallback holds and steps print the basis of the signal that matched. The transcript-evidence file check now runs only in `require` source mode, so a runtime-shaped copy without `core/worker-evidence/` still loads.
- **Console visual polish (feature 140):** the Console takes the Hallmark 'Console' surface tokens (graphite ground, hairline panels, calmer labels) in `tokens.css` and `DESIGN.md`, with the violet accent, the read-only contract, the fixed CSP and the layout unchanged. A new guard (`console/test/hallmark-rules.test.ts`) keeps a few rules from the MIT-licensed Hallmark skill (`overflow-x: clip`, spacing from the scale, a text colour on dark surfaces). Hallmark lint over the rendered views fell from 6/14/4 to 6/14/2 (FAIL/REFLEX/WARN, one project, one run); the uppercase-label rule is deliberately not applied to table heads and status labels.
- **Hook startup is faster:** `session-context` p50 235 to 68 ms, `pre-implementation-gate` 78 to 43 ms, `stop-check` 50 to 27 ms (30 runs each, one M3 Max, node 26.12.1, load not controlled), with output bytes, exit codes and fail-open behaviour unchanged. The perf budget rows for the gate, `session-context` and `compact-text` are re-measured under a new machine entry for node 26.12.1.
- **Codex protected paths:** the registry records `isolatedEdit.protectedPaths` (`.git`, `.agents`, `.codex`, `.aws`, from a manual probe on codex-cli 0.164.0, nine names tried), and a task whose declared files start at one of them is not dispatched to Codex as an edit task (gap `protected-path`).
- **Lifecycle identity rows:** antigravity, copilot, claude and kiro are `enforced` from live probes of launcher environment forwarding (2026-11-05); codex, opencode and pi stay `limitation`.

### Fixed
- **Windows CI portability:** 124 failing Windows tests fell to 21 on real `windows-latest` runs (git config null device, path separators, bash lookup, jq CRLF, exec bits); `cross-os-tests.yml` gains a `workflow_dispatch` trigger with an `os_matrix` input. The Windows leg stays non-blocking (issue #11) and 21 tests still fail there.
- **PreCompact stdout** is confirmed live on Claude Code 2.1.311 to reach the compaction summary (still undocumented upstream; hook comments updated).
- Follow-up sweep fixes: a stale-lock reclaim now also waits for the Python child, stale tmp unlinks count against the removal cap, roadmap rows of a class the loop does not run show Status `manual`, and the drift baseline is refreshed (issue #71).

## [2.0.3] - 2026-11-05

### Changed
- **Upstream drift review (issue #71):** 50 watched pages across the eight harness doc sets were reviewed against the facts DoFlow records; the drift baseline is refreshed (`npm run drift -- --update`, now `drifted=0`). Two recorded facts changed. The Antigravity CLI docs now also list `~/.gemini/skills/` and `~/.gemini/antigravity-cli/skills/` as global skills paths; the install target `~/.gemini/config/skills` is unchanged and was confirmed to load on agy 1.5.0 (note in `harnesses.json` and `docs/setup.md`). The Codex event table records the new `PreModelRequest` and `PostModelRequest` hook events as not wired.

## [2.0.2] - 2026-11-05

### Added
- **Nine-section `data-model.md` template (feature 139):** the template now has a domain inventory and data dictionary, one lifecycle per stateful entity (state diagram plus transition and illegal-transition tables), cross-entity coupling, invariants, an ownership matrix, an event catalogue, and retention, PII and migration. Every row names its Source (`FR-###`, `NFR-###`, `IC-###`, `code:<path>:<line>` or `proposed`); a `proposed` row is copied to design.md Open Points. A worked example loads on demand from `do-design/references/data_model_example.md`. Guard G18 checks entity coverage, state parity and Source cells. The `feature` context rail rises to 248,726 bytes.
- **The review package carries the must-carry rules block** (FU-txy416).

### Changed
- **`update` without `-t` acts on the harnesses already installed** (it installed claude into a project that had only codex).
- **`remove` deletes the instruction files DoFlow created** (pi, opencode, copilot; `opencode.json` when it is left empty), and a whitespace-only leftover counts as absent on the next install; `status` stops listing a removed harness.
- **Every `advice.*` setting is security-relevant:** `config set` and `config unset` refuse all of them, as the docs already said. `config set` writes through a symlinked settings file and keeps the link; a link pointing outside the project is refused. A rewrite that would change a number of more than 15 digits is refused.
- **Release detection:** an unrecorded tag takes a feature out of a release only when it is stable and earlier than the tag being recorded.
- **Roadmap rows of a class the loop does not run** show Status `manual`.

### Fixed
- **macOS path aliasing:** a project installed through `/var/...` and updated, reconciled or removed from `/private/var/...` no longer fails; the project root is canonical.
- **`remove -t pi` over a project installed by v1.14.2 or 0fcd973** no longer fails verification.
- **Antigravity `remove` restores `AGENTS.md` byte for byte** (each cycle used to add a newline); a stale `~/.gemini/bin/doflow-run` shim is retired when it matches a known legacy hash.
- **Storage and locks:** stale tmp unlinks count against the removal cap; the semantic lock is not reclaimed while its Python child lives; foreign report folders are kept when their root is missing.
- **Shared perf fixtures** reach the policy main path; the Pi advisory row is marked unverified; the unread `foreignMaxAgeDays` key is gone.
- About one hundred smaller follow-up fixes from the 2026-11-04 sweeps (FU-ids in the commit subjects), mostly guard, test-isolation, parser and error-message corrections.

## [2.0.1] - 2026-11-03

### Added
- **Feature 136 (additional-context intake):** `doflow intake --action sort|preview|undo|list|file-prompt` sorts the loose files a person drops into a feature's `additional-context/` folder into the folders `raw-prd`, `hld`, `discuss-session` and `references`, by file name and extension only, with the categories in `core/registry/intake.json` (a package can add more through the `intake-category` contribution point). `preview` changes nothing, `undo` puts the last sorted run back, `list` shows each file with its folder, kind, size and hash, and `file-prompt --stdin|--file <path>` keeps pasted prompt text verbatim as a `prompt` file. Nothing is deleted or overwritten, every move is checked by hash, and a file saved in the last minute waits for the next run. `/do-brainstorm` step 4 runs `list`, `file-prompt` and `sort`, and stages cite the files as `doflow.intake` `user-provided` evidence. A usage error exits 2, including an unknown feature slug on every action; the `--stdin` read is size-bounded.
- **`doflow attendance` tells a skill whether a person is watching:** `doflow attendance --task-id <slug> [--run <id>]` prints `unattended <source>` or `attended <reason>`, and the roadmap loop's `perform` envelopes carry `attendance: {mode: "unattended", run}`. The post-merge verification stage reads as unattended through a `slot.postMerge` marker the loop sets and clears; a finished row (`slot.done`) reads as attended. Read-only; no permission change.
- **`doflow worktree --action cleanup --slug <slug>`:** removes a merged feature's worktree and branch, never by force, and refuses with a reason when the feature is kept, the roadmap lease is held, the row has no `DoFlow-Row` merge on develop, or the caller stands inside the worktree.
- **`--view brief|full` on `classify`, `lifecycle --action overview` and `followup --action list`, with guard G80:** `doflow classify --view brief` keeps the outcome, the reason or message, `validClasses`, `suggestions`, the fit state, reason and `hostingClasses`, `secondOpinion` and the workflow's stage and gate skeleton, and adds a `Full view` next line; `doflow lifecycle --action overview --view brief` drops `features` and `featuresShown`, reduces each follow-up to `id`, `statement` and `source` (plus `pending` with `--maintain`) and each goal to `goal`, `outcome`, `items`, `proposeDone`, `nudges` and `conflicts`, and lists 10 follow-ups in JSON (`--maintain` keeps 50); its text answer and `next` lines are the same in both views, and it adds no `Full view` line. Both default to `full`, the answer they returned before. `followup --action list` also takes `--cursor <c>` (the `nextCursor` of the page before), `--limit <n>` (at most 100) and `--ids <FU-a,FU-b>`. In a JSON answer the `Full view` and `Full view of this page` lines end with `--json`. Guard G80 (`test/guards/verb-budget.test.ts`) caps each read-only verb's stdout on a fixed fixture, and guard G81 (`test/guards/verb-view-consumers.test.ts`) fails when a brief keep list drops a key a skill that calls it with `--view brief` names. JSON from `followup`, `lifecycle`, `goal` and `classify` now prints on one line when stdout is not a terminal and indented on a terminal. The overview's `next` line for the rest of the follow-ups now reads `Page through all <open> open follow-ups: doflow-run followup --action list`.

### Changed
- **`followup --action list` answers brief and pages by default:** each item keeps `id`, `state` and `statement`, 10 items to a page, with `view`, `shown`, `nextCursor` and `next` in the answer; text mode pages the same way. A script that reads other item fields, or the whole list in one answer, adds `--view full`: with no `--cursor` and no `--limit` it returns the previous object unchanged. Behaviour change for any caller of the default list. `--view`, `--cursor` and `--limit` on another `followup` action are a usage error (exit 2).
- **`roadmap promote` asks the person on the terminal:** `doflow roadmap promote <id...>` no longer needs autopilot verifiably off. It still requires an interactive terminal on stdin (`needs-person-tty`), validates the named rows first, then prints their ids and titles and asks `Promote <n> row(s): <ids>? [y/N]` on the controlling terminal (`/dev/tty`). No `/dev/tty`, or any answer other than `y` or `yes`, is refused with the new reason `needs-person-confirm` (exit 1, nothing written). There is no `--yes` flag or environment variable. Promote no longer reads or changes the autopilot switch, so the `needs-person` refusal and the three-step toggle are gone. A process with a controlling terminal can still answer, so this is a person check, not proof of a person.
- **Roadmap loop classes:** the loop now runs `bug`, `refactor`, `documentation` and `trivial-edit` rows as well as `feature`, each through gate-b with `minSeats: 2` (`core/registry/gates.json` has a gate-b entry for each). `dependency-change` is not in the loop: gate-b denies any change to the `dependencies`, `devDependencies`, `peerDependencies` or `optionalDependencies` of `package.json` as a protected path, so the row is skipped as `class-unsupported`, as `research`, `review` and `operations` rows are. Behaviour change for the autopilot; no permission change.
- **Gate-b accepts a recorded default on a note or should-fix:** a `user-accepted` finding of severity `note` or `should-fix` is accepted when its decision is on the `question`, `gate`, `prompt` or `default` channel; `default` is the agent's own recorded decision, so an unattended session can record what it decided. Policy evaluation still denies every `user-accepted` blocker (`user-accepted-needs-person:<id>`) whatever the decision channel, because any session can write that register entry; only a person approving gate-b gets past it. Behaviour change for gate-b: the autopilot can now merge past a recorded default on a minor finding.
- **`roadmap seed apply|amend` can land rows ready on a `y`:** from a terminal, rows land ready when autopilot is verifiably off or when you answer `y` or `yes` to a `[y/N]` prompt on `/dev/tty` (60 seconds, seed only; the prompt is not verified in a live terminal session). Otherwise they land `proposed` as before. The prompt is a speed bump, not proof of a person: a process with a pseudo-terminal can answer it.
- **Hooks advise instead of block:** the pre-implementation gate, `stop-check`, and bridge and front-door faults no longer deny. They record an advisory and exit 0; the advice is meant to reach the model on Claude Code and Codex PreToolUse (`additionalContext`; not verified in a live session), and is record-only on Copilot, Pi, Antigravity and Kiro Stop (Kiro PreToolUse prints a stderr line). The runtime still enforces order and readiness at the stage handoff (`orchestrate handoff`, `complete-stage`, `verify`). Still blocking: `mcp-tool-guard` on a blocked pattern and, as an opt-in under `DOFLOW_FAULT_PROFILE=strict-1`, faults of `pre-implementation-gate` and `mcp-tool-guard`; `stop-check` faults always proceed. No hook stops an edit of the gate's evidence files any more. Behaviour change: a source edit made before `requirement.md`, `design.md` and `plan.md` exist is no longer stopped by a hook.
- **Unattended stages decide by rule:** when `attendance` prints `unattended`, RULE_04 applies to a stage skill's questions: it records a default (`decision --channel default`) or halts and holds the row. Gates are never defaulted. Guidance change; no code path changed.
- **`git push` and `git tag` ask in Claude Code:** the projected Claude `settings.json` adds `permissions.ask` entries for `git push` and `git tag`, so those commands prompt instead of running under the blanket `Bash(git *:*)` allow. Permission change, not verified in a live Claude session. A `permissions` array you wrote yourself wins whole and is not merged; `doflow doctor` warns (`claude-permissions-user-array`) when your array hides the projected entries. Codex and OpenCode are unchanged.

### Removed
- **The `pre-bash-guard` hook:** DoFlow no longer stops destructive shell commands with a hook. The hook, its `blocked-patterns.conf` and every harness front door for it (Claude, Codex, Copilot, Kiro, Antigravity, Pi) are gone, so `git reset --hard`, `git clean`, force pushes, `rm -rf` of a root or home path, `DROP` and `TRUNCATE`, `dd` and the rest of that list are no longer stopped by a DoFlow hook. What stays: the `permissions.deny` list DoFlow writes into Claude Code settings (`git push --force*`, `git reset --hard*`, `git clean -fd*`), and the opt-in OpenCode permissions, which derive from that same list. Those are permission rules of the harness, separate from any hook, and each harness's own permission layer still applies. `pre-implementation-gate`, `mcp-tool-guard`, `stop-check` and the other hooks are unchanged. With the hook go the Pi `bash` route, the `pre-bash-guard` coverage rows in `core/registry/lifecycle.json`, the `guard.workerDropDatabases` setting and the `DOFLOW_GUARD_DROP_DATABASES` launch variable (feature 112), which existed only for the hook, and the `hook.*.pre-bash-guard` perf surfaces. `rule-safety-conflict-order` is now advisory because no hook enforces it. `doflow install -f` and `doflow update` drop the old entry from an existing Claude `settings.json` and Codex `hooks.json` (the Codex entry only when it is DoFlow's exact command), delete the deployed Codex `pre-bash-guard.sh` and release its ledger row, and keep every hook the user added; the Copilot, Kiro and Pi files are DoFlow-owned and are pruned as before.
- **Six docs pages:** `docs/flags.md`, `docs/capability-map.md`, `docs/enterprise-governance.md`, `docs/distribution-notes.md`, `docs/architecture.md` and `docs/refactor-plan.md` are gone, with their `mkdocs.yml` nav entries, their `docs/index.md` rows and their `docs/llms.txt` lines; links to them in `README.md`, `docs/guide.md`, `docs/setup.md`, `docs/reference.md` and `docs/how-doflow-work.md` were reworded or dropped. `npm run docs:blocks` no longer maintains the `capability-matrix`, `enforcement-matrix` and `context-behaviour-matrix` blocks, and the renderers only those blocks used (`renderEnforcementMatrix` and `renderBehaviourMatrix` in `src/lifecycle/coverage.ts`, the capability-matrix renderer and `inert()` in `src/release/docs-blocks.ts`) are deleted. Guards that went with the pages: G10 (`test/guards/flag-index.test.ts`), the G8 capability-matrix cell check, G34.2 (the architecture page's Lifecycle bridges section), G36.6 (the rendered enforcement matrix), G39.3 (the rendered behaviour block), the whole of `test/runtime/behaviour-matrix.test.ts`, the matrix-sort test in `test/runtime/enforcement.test.ts`, the guard-inventory half of the 088 docs test in `test/guards/telemetry-contract.test.ts`, the N-c always_on sentence test in the Antigravity adapter tests, and the coverage-renderer (IC-003) and coverage-row (C-6) tests in `test/release/docs-blocks.test.ts`. `doflow status` no longer prints a pointer to the capability map after the Codex capability-gaps line, and the Copilot plugin note in `core/registry/harnesses.json` no longer cites the distribution notes.
- **`declareCompletion`:** the function and the unread `completion` block of the verification policy (`requires`, `override`, `overrideRequiresAccepter`) are gone. Nothing called or read them; no behaviour changes.

## [2.0.0] - 2026-10-30

First stable 2.x release. These notes are for upgrading from the last stable release, 1.24.1. 2.0.0 consolidates 2.0.0-beta.1 to 2.0.0-beta.7: the TypeScript runtime (run by Node's type stripper, shipped as JavaScript built at pack time), layered settings, the Console web UI, local third-party packages, the review and debate protocols, the roadmap loop, context delivery and evidence attempts, and a long run of hardening. The per-beta history is in the 2.0.0-beta.3, 2.0.0-beta.4, 2.0.0-beta.6 and 2.0.0-beta.7 entries below; this section merges them and drops what a later beta superseded.

**Node floor: `>=24.22.1`** (`engines.node`). 1.24.1 ran on Node 18 and later. 2.0.0-beta.3 raised the floor to `^22.18.0 || >=24.3.0` because the runtime is TypeScript; 2.0.0-beta.7 (maint-node24-floor) raised it to `>=24.22.1` and dropped Node 22, after the 2026-10-21 Node 24 security release (CVE-2026-111497). On an older Node, `doflow` exits 2 with `doflow: Node <version> is not supported; doflow needs Node >=24.22.1 (Node 22 and Node 24 before 24.22.1 are no longer supported).` before it loads any module. Check with `node -v` and upgrade Node before installing or updating DoFlow. To stay on Node 18 or 20, pin `@khoavu882/doflow@1.24.1`. `doflow doctor` warns when the running Node is below the patched release of its line (24.22.1 or 26.12.1).

### Added
- **Console web UI (feature 093, 133; `doflow ui`):** `console/` is a new package, `@khoavu882/doflow-ui` (0.1.0, `private` until its owner publishes it, no runtime dependency). `doflow ui [<project>] [--port N]` starts a local, read-only web UI that binds `127.0.0.1`, opens through a one-use launch link and answers only `GET` besides the session exchange. Views: Runs, Run (timeline, replay), Task graph, Workflows, Sessions and Fleet (every DoFlow project on the machine, the agent tree, one agent's masked response stream). It needs Node 24.22.1 or later and exits 2 with an install hint when it is not found. `doflow ui --listen-address <private IP> --tls-cert <path> --tls-key <path>` serves it over HTTPS on a private interface for phone access. Feature 133 adds a slower refresh while no run is live, a Pause updates / Resume updates control, one shortcut registry with a `?` help dialog and a `console/DESIGN.md` generated from the tokens. The core gained read-only verbs for it: `orchestrate --action timeline|list`, `primary --action observed`, `slot --action peek`, `fleet --action projects|tree`, `transcript --action read|stats`. Not yet checked in a browser: the page's layout, themes, the live stream, the pause control and the help dialog.
- **Local third-party packages (feature 122):** `doflow package` adds a package from a local directory (`check`, `add`, `enable`, `disable`, `trust`, `exempt`, `revoke`, `verify`, `remove`, `new`). A package contributes review and debate presets, skills and agents; skills and agents are projected into the globally installed harnesses once the package is trusted and enabled. `add --source git:...|npm:...` pins and fetches after an exact person fetch grant (`--ignore-scripts` is always passed). `/do package <idea>` guides an idea into `package --action new`. `trust` and `exempt` print the line a person adds to `<config home>/packages/grants.jsonl`; DoFlow never writes that file. Unverified: whether a given git host permits fetch by commit, and whether `npm pack` of a registry spec runs lifecycle scripts.
- **Review and debate protocol (feature 119, 095, 095b):** `core/registry/protocols.json` holds the presets `review-deep`, `review-single`, `debate-2` and `debate-3`, the lens catalogue and the locked invariants; `doflow protocol --action list|resolve` prints them. `doflow review --action start` checks that `HEAD` has a clean-tree verify PASS, decides the review depth and prints the protocol; `review --action check` validates `review/findings.json` and writes one counts-only `review.run` telemetry line. `doflow config schema|validate|set|unset` lists, checks, writes and removes settings per layer and refuses security-relevant keys. `bench review-miss` is an offline suite that scores whether a reviewer re-finds earlier defects.
- **Layered settings (2.0.0-beta.6):** user `settings.json`, project `.doflow/settings.json` and `.doflow/settings.local.json`, plus the registry `core/registry/settings.json`; `doflow config list [--json] [--show-origin] [-g]` shows the effective settings and where each came from. New keys include `review.*`, `debate.preset`, `primary.*`, `workers.enabled|models|billing`, `models.enabled`, `autopilot.enabled`, `dispatch.fallback`, `verify.reuse` and `guard.workerDropDatabases`.
- **Roadmap loop and seed (feature 108, 113, 114, maint-thin):** `doflow roadmap --action render|status|next|audit` is a session-driven runner that does at most one step per call; the roadmap seed is `agent-docs/roadmap/rows.json` and `roadmap seed --action check|apply|amend` validates and writes it. The gate policy is data in `core/registry/gates.json`; the kill switch `autopilot.enabled` ships `off`. `/do program <goal>` researches a programme-sized goal and writes a roadmap draft for a person to land. `roadmap init-policy [--commit]` writes the packaged gate policy for review. `roadmap promote <id...>` is person-only and makes `proposed` rows ready. Nothing in the loop pushes, tags, publishes or installs.
- **Parallel execution (feature 115):** `doflow plan-check <plan path> [--json]` prints the one plan verdict; `doflow slot --action run|list|release` is a named, machine-wide queue with one holder per name.
- **Primary session and worker governance (feature 120, 126, 109, 106):** the `primary.*` settings declare the primary harness and model, and `doflow primary --action resolve` reports whether it is confirmed; `workers.enabled` and `workers.models` bind tiers to models per worker; `doflow models` and a worker-pool view in `doctor` come from the model catalogue sync (feature 126); `worker --action evidence` records harness capability evidence (feature 109); a quota failure moves a dispatch down a fallback ladder under `--fallback off|ask|auto` and `--ladder` (feature 106); `workers.billing` records which workers are free or metered for `dispatch --billing-cap free`.
- **Context delivery and evidence attempts (features 075, 076):** `doflow context-pack` caps the whole payload in UTF-8 bytes (225000 for `feature`, 85000 `dependency-change`, 71000 `bug` and `refactor`, 57000 `documentation`, 45000 `operations`, 42000 `review`, 35302 `research`, 30000 `trivial-edit`, or `--max-bytes <n>`, or `--harness <id>`), keeps mandatory content whole, lists every omission with an id and a reason, and writes a delivery record (at most 5 per task; `--no-record` skips it). It supports pointer delivery (`--expand <pointerId> --reason <text>`), `--since <digest>` and `--bare`. `doflow evidence --action add --need <intent>` binds an item to one declared retrieval need, `--absence` records an empty answer, and `doflow retrieval-plan --action attempt` records a fallback or failed lookup. Evidence file items record `gitCommit`, `fileHash` and `isDirty`. A stage handoff now records the context packs that stage was handed (issue #9 stage 3), and `trace spans` shows them.
- **Verification (features 088, 088b, 089, 090, 117):** telemetry contract v1 in `core/registry/telemetry.json` (`DOFLOW_TELEMETRY=off` disables writes), verification levels L0 to L3, failed-first execution order and in-flight dedup (`DOFLOW_VERIFY_V0=off` switches V0 off), impact-selected targeted tests for L1 and L2, and reuse of a recorded PASS for an L1 or L2 check. Reuse ships off (`verify.reuse` in `<config home>/settings.json`, global-only, default `off`) and is for deterministic checks only. Feature 117 adds an opt-in seeded schedule sampler for the task-attempt ledger under `test/explore/`, outside `npm test`.
- **Trace and bench (features 091, 096, 097; 2.0.0-beta.6):** `doflow-run trace spans` projects spans from the run ledger, telemetry and attempt records; `doflow trace analyze` runs three detectors (latency hotspots, redundant verification, retry loops); opt-in `doflow trace export --otlp-http` exports OTLP/HTTP JSON (`--dry-run` sends nothing; the real collector check is not done). `bench noise`, `bench report` and `bench agentic` measure eval noise and compare two arms against it; no paid call has been made for the agentic baseline.
- **Experimental capability layers (features 083, 084, 085, 102, 103, 121):** graph rerank ablation for knowledge search; per-kind advice shadow mode; rollout profiles with a rollback controller; a rule ledger and ablation simulation; local-model capabilities with loopback execution; an agent-teams coordination protocol. For feature 103, the write-ownership admission controller and the reviewer independence guard are modules that only `doflow doctor` loads (its `team` report); no dispatch path calls them, so neither is enforced yet.
- **Agent roster and guards (features 118, 135, 131, 130, 132):** seven agent specs, including `delivery-lead` and `reviewer`; every workflow stage names its agent. Each agent declares `access` and a `tool-scope`, projected to each harness's own tool names (enforced on Claude Code, Copilot CLI, Kiro and OpenCode; Codex, Pi and Antigravity cannot express a scope). Every agent ends its report with a `Status:` line (`done`, `done-with-concerns`, `needs-context`, `blocked`), and every worker brief carries a "Rules that apply to you" block. `doflow rules` prints the values the runtime owns, each with its source. `do-document` and the `research-writer` agent follow house prose rules, and `doc_quality_checker.py` gains `--voice` and `--facts-diff`.
- **Hooks and enforcement:** the `doflow enforcement` verb reports which harness and policy pairs are enforced and what they do not cover; Pi installs a `tool_call` guard extension; `DOFLOW_FAULT_PROFILE` selects compat or strict fault behaviour and `DOFLOW_BRIDGE_TRACE` traces bridge decisions. Worker sessions get scoped git, SQL and database-drop exemptions (feature 112).
- **Windows (issue #11):** path spelling, folder `fsync`, lock directory creation, `PATHEXT` lookup, the working-directory hash and masking of a Windows home on win32. The Windows CI leg stays informational.
- **Release tooling (feature 085a, 087b):** `release:rehearse` exercises the release checks in an isolated clone; the preflight adds `stable-allowed`, `version-ahead`, `changelog-names-merges` and `tag-at-head`; the release workflow creates a draft GitHub Release, publishes prereleases under `beta-candidate`, verifies the registry install, promotes the dist-tag and then publishes the Release. The docs site has five sections, a Settings page and generated reference tables (`npm run docs:blocks`).
- **Smaller additions:** `doflow-run model-role --exclude-family` (feature 105); a bounded ideation-research pass in `/do-brainstorm` and `/do-design` (feature 104); the `doflow orchestrate` `list` action and `revision` in run snapshots, and the `DOFLOW_UPKEEP=off` switch (feature 092); `doflow-run paths --json` `feature_root`; roadmap cleanup copies the gitignored feature folder to the main checkout before it removes a worktree.

### Changed
- **Breaking (installed output shape):** the installed runtime files under `.doflow/runtime` that were `.js` are `.ts` from 2.0.0-beta.3 (`bin/doflow.js` and the `doflow` and `doflow-run` entry points do not move); 2.0.0-beta.4 ships the published package as `.js` built at pack time, and source checkouts keep `.ts`. A script of your own that requires an installed runtime file by its old `.js` path breaks. Node's module compile cache is enabled at the CLI entry (`NODE_COMPILE_CACHE`, `NODE_DISABLE_COMPILE_CACHE`).
- **Breaking for direct policy callers:** hook policies accept envelope v1 only. The legacy native-field and unversioned `doflow_event` decoder is removed; a script that pipes native hook payloads to a policy must send v1 or call `bridge.sh`. Input without envelope v1 follows the explicit out-of-step rule.
- **Config home rule:** `XDG_CONFIG_HOME` when it is an absolute path, else `$HOME/.config` when `HOME` is an absolute path, else there is no config home. A relative `XDG_CONFIG_HOME` is ignored, so session state moves to `$HOME/.config/doflow/session-env` and the old folder is no longer read. With no config home the hooks continue instead of exiting, and `doflow advise --action configure` exits 2 with a usage message.
- **Settings sources:** failure capture reads `failure.capture` from `<config home>/settings.json` (any value other than `"on"`, or an unreadable file, means off). `advise --action configure` and `failure --action capture --set on|off` write `settings.json`. A linked worktree with no settings files of its own reads project settings from the main checkout. `doflow config list` redacts URL query values and user information. Settings written by 2.0.0 are not read by earlier betas, which keep reading `decision-model.json` and `failures/off`.
- **`advice.model` is security-relevant:** an invalid `advice.model` in a user or project layer, including a malformed project `decision-model.json`, turns advice off, and `doflow config list` exits 1 for it.
- **Review defaults and gates:** `review.preset` defaults to `review-single` (1 seat, 1 round); the gate-b seat floor (`minSeats: 2`) binds unless autopilot is verifiably off. The Constitution Check is no longer advisory: the `do-plan` stage refuses a MUST principle marked FAIL or without a row in `plan.md` section 2, with no waiver. A plan written before this change needs that table before its planning stage can complete.
- **Dispatch defaults:** with codex probed, `dispatch --mode auto` and `worker --action select --edit` pick codex as a subagent worker and each such run spends model calls; `--mode sequential` is the kill switch. The review hold applies to `reviewer`, not `quality-guardian`.
- **Agent files and guidance, installed output:** agent files go through per-harness transforms, and the `reviewer` carries each harness's read-only limit keys; Kiro steering, Copilot instructions and Antigravity rules hold the same 7 core guidance files (feature 107-B), and `doflow update` migrates existing installs, keeping a file you edited. The four `RULE_0x` files and `FLAGS.md` are merged into `rules/RULES.md` (row 130). Skill frontmatter keys only Claude Code documents (`argument-hint`, `effort`) reach the other harnesses under `metadata:`.
- **Records in a linked worktree (feature 115):** per-task records are always read and written in the main checkout, and every task id other than its feature's slug is kept under `<store>/<slug>/` whenever a feature slug resolves; flat records stay readable in place.
- **Context packs and evidence:** `doflow context-pack` exits 3 (`OVERFLOW`) when mandatory content plus omission records exceed the cap (the pack is still emitted whole); exit precedence is 2, then 3, then 1 (empty pack), then 0. `retrieval-plan` matches evidence to a need by `queryRef` and `attemptRef` instead of by provider. A claim backed only by `UNKNOWN`-freshness evidence stays a hypothesis; only `FRESH` evidence supports it. Score-shaped fields are refused on every write path.
- **Hooks:** lifecycle plans that change shared hooks refresh outdated front doors for other installed harnesses at that scope; a stop check with no state allows the turn; the shared PreCompact text names acceptance criteria and pending verification of the active task (feature 116).
- **Design template and feature pointer:** the `design.md` template opens with Concepts and Journeys; the runtime keeps one `.doflow/state/feature/<id>.json` per checkout naming the active feature, and `lifecycle --action status` with no `--slug` compares it with the branch.
- **Other:** `--commit` is valid only with `roadmap`; the pre-implementation gate never skips `.doflow/` or `agent-docs/doflow/`; `doflow review --bogus` exits 2.

### Deprecated
- `decision-model.json`, the one-line `prune` files and the `failures/off` sentinel were still read through 2.5.0, the last version that read them; later versions ignore them (see Unreleased, Removed). Until 2.5.0, `doflow config list` named each legacy source and the `settings.json` key that replaces it.

### Removed
- **Gemini CLI harness (feature 127):** Gemini CLI was replaced upstream by Antigravity CLI, so the `gemini` harness, its adapter, hooks, probe and `--target gemini` are gone; DoFlow projects into seven harnesses. `-t gemini` and `--target gemini` are refused with a pointer to Antigravity, and `workers.enabled`, `workers.models`, `workers.billing` and `primary.harness` ignore a retired id. An existing Gemini CLI install is released on the next `doflow install` or `doflow update` in that scope; files you edited are kept, and `install`, `update` and `reconcile` back up the files the release changes. At global scope Antigravity writes its guidance-pointer section into `~/.gemini/GEMINI.md`.
- `gemini.js`, `arg-fields.js`, the shared hooks `hooks.json` and the Antigravity plugin hook declarations for files it does not install.
- `reviewDepth.depths` in `verification.json` (seat counts now come from the protocol presets).

### Fixed
- **npm install runs:** the published package ships JavaScript built at pack time. 2.0.0-beta.3 shipped `.ts` under `node_modules`, which Node refuses to run, and is deprecated.
- **`doflow update` and `rollback`:** `update` prunes runtime files a newer version no longer ships (only when their bytes still match the record; edited, unrecorded and symlinked files are kept and named), reports what it retained, and `--dry-run` lists every file it would prune or keep. `rollback` restores the ownership ledger together with the files. A rename that changes only letter case no longer deletes the file the same run just wrote on a case-insensitive filesystem.
- **Settled failures reappear once:** a failure's fingerprint includes the module path of its frame, which now ends `.ts`, so each failure you settled on 1.24.x shows up once as a new entry; settle it again with `doflow-run failure --action settle --fp <fp> --as noise|fixed|imported --reason "<why>"`.
- **Locks:** the per-file task-state lock and the slot queue lock could be held by two processes at once after a stale-lock reclaim; both now use an owner entry and a checked write (feature 117 Phase C), and a `slot run` holder no longer starves on a loaded host.
- **`doflow advise` in packaged installs:** the advice registry check looked for the provider adapter at `.ts` and stopped on every installed package; it now uses the registry module's own extension.
- **`orchestrate`:** reading a run file follows no link and cannot block on a FIFO; `status` finds a namespaced run without `--slug`; `start --dry-run` exits 2 instead of ignoring the flag.
- **Readiness and verification:** evidence for a file that exists only in a linked worktree resolves there; a superseded evidence item no longer counts as support; a stale verification-reuse PASS is evicted when the key read before a check faulted.
- **Roadmap:** `seed --action amend` on a `proposed` row keeps it proposed; cleanup no longer loses a feature artifact when the main checkout holds a different copy; `context-pack` no longer links a delivery to a run chosen by branch name alone.
- **Smaller fixes:** `doflow doctor` retries its git probe once after a timeout; the capability table reports Copilot and Pi settings as unavailable; space-separated flag values work in the `do-*.sh` helpers; the unknown-flag message is print-safe; a repeated `remove -t <harness>` exits 0; body masking covers `curl -u`, `mysql -p` and `password <value>`; backup pruning keeps concurrent backups and removes atomically; a corrupt state file no longer echoes its bytes; `git worktree prune` no longer forgets unrelated worktrees. Linux CI no longer depends on a global git identity.

### Upgrade notes
- Upgrade Node to `>=24.22.1` before running `npx @khoavu882/doflow` or `doflow update`; Node 18, 20, 22 and Node 24 before 24.22.1 are refused.
- A script that runs `doflow context-pack` and treats any non-zero exit as "no context" must tell exit 3 (mandatory content over the cap; the pack is complete) from exit 1 (nothing recorded). `recorded: false` with `reason: "store-locked"`, `"store-unwritable"` or `"store-unreadable"` means the delivery record was not written; the pack is unaffected. `--since` is answered with a full pack and `deltaRefused: "retention-unproven"` or `"harness-unstated"`, because harness retention of earlier context is unproven.
- Retrieval evidence for a plan that has a `planId` must be recorded with `--need <intent>`; an item recorded without it is unbound and a requirement that only it could satisfy returns `NEEDS_EVIDENCE` with `unbound-retrieval-evidence`. A requirement that rests only on an empty answer from a `STALE` or `UNKNOWN` index returns `NEEDS_EVIDENCE` with `stale-absence-unverified`. A caller-supplied `queryRef`, `attemptRef` or `result` on `evidence --action add` is refused with the command that fixes it. Existing evidence ledgers, retrieval plans and claim stores load unchanged.
- Recording a package writes the global lock as version 2, which an older DoFlow cannot read and refuses; `doflow package --action list` says so while the lock is version 2.
- Correction to the 2.0.0-beta.7 notes (feature 103): they overstated the write-ownership admission controller and the reviewer independence guard; neither is enforced yet.
- Install the runtime and the skills together: a runtime from before feature 095b rejects a `review/findings.json` that carries `depth` or `risk`.

## [2.0.0-beta.7] - 2026-10-27

### Added
- **Feature 083 (Graph rerank ablation):** bounded graph traversal, a safe lexical fallback, and the G-P3 ablation harness for knowledge search.
- **Feature 084 (Advisor shadow):** per-kind shadow mode for advice, consequence correlation, and an elevation invariant.
- **Feature 085 (Rollout profiles):** rollout profiles, an instant rollback controller, and harness context profiles.
- **Feature 102 (Guidance ablation):** a rule ledger, a never-ablate safety invariant, and an ablation simulation engine.
- **Feature 103 (Agent teams):** an agent-teams coordination protocol, with a write-ownership admission controller and a reviewer independence guard as modules. Only `doflow doctor` loads them (its `team` report); no dispatch path calls them yet, so neither enforces anything in this release.
- **Feature 121 (Local model capabilities):** local-model capabilities, a capability-provider point, loopback execution, and data sanitization.
- **Feature 126 (Worker pool sync):** model catalogue sync, harness probes, the `models.enabled` setting, the `doflow models` command, and a worker-pool view in `doflow doctor`.
- **Row 131 (skill structure lint, G75):** a new guard fails when a skill reference names another reference its own SKILL.md does not name (reads stay one hop from SKILL.md), when a reference over 300 lines has no contents list, when an agent spec has no `tool-scope`, and when the agent specs' combined descriptions pass Claude Code's documented 15,000-token subagent listing cap or the 1,040-character growth ratchet that stands in for the harnesses whose vendors document no cap. `core/registry/guidance-caps.json` gains `agent_description_caps` (one row per harness, with its page and the date read) and `agent_description_ratchet`. The chained pointers in `do`, `do-document`, `do-execute-plan` and `do-flow` references are now either named in SKILL.md as well or point back to it; `scaffold.md` gains a contents list; every agent spec declares `tool-scope: all`, which no harness receives.
- **Row 131 (portable skill frontmatter, G22):** `argument-hint` and `effort` stay at the top of each source `SKILL.md`, and Claude Code still receives them there. Codex, OpenCode, Pi, Copilot CLI, Kiro and Antigravity now receive them under `metadata:` as quoted strings, because only Claude Code documents them; no harness documents rejecting an unknown key, so none is dropped. `core/registry/contracts.json` gains `agentSkillsSpec` (the six Agent Skills spec keys) and, for every harness, the `skillFields` its vendor page documents with that page and the date it was read (2026-10-27). G22 fails on a key outside those lists, and on a harness that would receive a key it does not read without its `skill-frontmatter-<harness>` transform. Pi's adapter now applies a projection's transform.
- **Row 130 (guidance size caps, G74):** `core/registry/guidance-caps.json` records each harness's vendor-documented cap on always-loaded guidance with its source page and check date: Claude Code 4 MiB per file, Codex `project_doc_max_bytes` 32 KiB combined, Antigravity 24,000 B per rule file after includes (its 20,000-token budget is noted, not byte-checked); OpenCode, Pi, Copilot CLI and Kiro document none and carry `null`. G74 fails when a projected always-on file, measured after its includes with `MCP_INDEX.md` at its largest, exceeds its harness's per-file cap, or a harness's combined startup load exceeds a chain cap. The registry ratchet G-B2 is 22 files.
- **Row 130 (agent count, G63):** the roster size stated in prose is now checked: G63 fails when `README.md`, `docs/`, `core/shared/guidance/` or `core/shared/skills/` states a number of archetypes, specialists or agents that differs from the spec files under `core/shared/agent-specs/` (seven today). G14 no longer asserts "the five archetypes"; it only requires that the spec directory resolves.
- **Row 135 (agent hand-backs, tool scope, brief rules, feature pointer):** every agent spec, and every Codex agent TOML, ends its report with one `Status:` line from the hand-back enum (`done`, `done-with-concerns`, `needs-context`, `blocked`), defined once in `workflows.json` `agents.handback`; `delivery-lead` and `do-execute-plan` branch on it (G76). Each archetype's `tool-scope` names abstract categories (`read`, `edit`, `shell`, `web`, `agents`, `mcp`) that `core/registry/harnesses.json` `agentLimits.toolScope` projects to each harness's own tool names (enforced on Claude Code, Copilot CLI, Kiro and OpenCode; Codex, Pi and Antigravity get no tool field); the read-only limit only narrows the scope, MCP is granted one selector per registry server and never by wildcard, and OpenCode's permission block is closed (G77). Every worker brief, the static fallback included, carries a generated "Rules that apply to you" block copied from the must-carry lines of `RULES.md` into `core/registry/rules.json`, and ends with `Tools used:` then the `Status:` line (G78). The runtime writes a per-checkout feature pointer (`.doflow/state/feature/<hash>.json`) on `lifecycle init` and a feature run's start (catch-up included) and clears it on merge, a confirmed release or a completed run; `lifecycle status` without `--slug` reads it and, when it disagrees with the branch, reports both sides and exits 1.
- **Feature 132 (Writer voice):** `do-document` (all modes) and the `research-writer` agent now follow the house prose rules: `do-document` reads the guidance tree's `ARTIFACT_VOICE.md` before drafting, and `research-writer` carries a short inline copy (an agent spec may not name a file, guard G14). Both gain a "when not to act" and preserve-facts clause: leave a plain sentence alone, and never add, drop or change a number, name, date, citation or link. `doc_quality_checker.py` gains `--voice`, an opt-in, deterministic, stdlib-only check that quotes overused and sales words, chatbot residue, knowledge-limit phrases, "serves as", dash and curly-quote habits, Title Case headings, bold density and repeated sentence openers, skips code, block quotes, front matter and link targets, shows a weak tell only when two other tells share its paragraph, and prints no score. It also gains `--facts-diff <before> <after>`, which compares numbers, capitalised names, dates, URLs and citation markers: a fact only in the rewrite is an error (exit 1), one only in the source a warning. The word lists are our own; no third-party rule text was copied. Fixtures are in `test/code-review-fixtures.sh`. `do-document/SKILL.md` is 6,657 B (cap 20,000 B).
- **Feature 133 (Console live discipline, 093.1):** the Console's refresh interval grows x10 while no run is live (RUNNING or at a gate, not stale), is at least nodes/1000 s for a large task graph, and the stale age allows for that deliberate wait; the hidden-tab pause and the 5/10/30 s failure backoff are unchanged. A Pause updates / Resume updates control (and the `p` key) suspends polling or the Fleet stream for a view, the connection pill reads Paused, and resume refetches the full state. After a resume, a stream reopen or a tab return of over 30 s, per-item announcements are muted and one "Reconnected" notice is spoken; notices come from a closed set in `console/web/notices.js`. One shortcut registry, `console/web/keys.js` (`g` then `r|w|s|f` to go to a view, `p`, `?`, Esc), builds the `?` help dialog; the views no longer compare `event.key` to Escape themselves. New checks: `console/scripts/check-diagrams.ts` enforces the `DIAGRAM_GUIDE.md` budget (12 nodes, 16 edges) and fails an edge that crosses a node on the nine workflow SVGs, and `console/DESIGN.md` (tokens, components, states, do/don't for agents) is generated from `tokens.css` and `app.css` with a drift test. No dependency added. Not yet checked in a browser: the pause control and the help dialog in both themes and at phone width, focus return after Esc, and screen-reader wording of the notices.
- **Feature 093 (Console web UI, separate package):** `console/` is a new package, `@khoavu882/doflow-ui` (version 0.1.0, marked `private` until its owner publishes it, no runtime dependency), and `doflow ui [<project>] [--port N]` starts it; exit 2 with an install hint when it is not found. The Console is a local, read-only web UI: it binds `127.0.0.1`, opens through a one-use launch link, answers only `GET` besides the `POST /api/session` exchange, runs a fixed list of read verbs, and sends the page CSP with no inline script or style. Views: Runs (stage rail with gate markers), Run (current activity, timeline, replay), Task graph, Workflows (diagrams built ahead of time with a pinned Pele, run by hand; see `console/README.md`), Sessions (checkouts, hook sessions, workers, slot holders and conflicts, with a footer of what it cannot see) and Fleet (every DoFlow project on the machine, the agent tree, traffic, "working together", and one agent's masked response stream over Server-Sent Events, polling when the stream is unavailable). Transcript text is masked, best effort. Fleet reads transcripts for Claude Code, Codex, Kiro, Copilot CLI and Pi; Antigravity (no session id) and OpenCode (no reader) show DoFlow's own records only, and Windows locations are unverified. **Core additions, all read-only and written to no store:** `orchestrate --action timeline`, an `attempts` field (with `worktreeKey`, `run` and `lineage`) on each task of `task-attempt --action inspect`, `primary --action observed`, `slot --action peek`, `fleet --action projects|tree`, `transcript --action read|stats`, and the registry `core/registry/transcripts.json`; `docs/reference.md` has a row for each. The Console needs Node 24.22.1 or later and a core in its `doflowCore` range. Not yet checked: the page in a browser (layout, themes, the live stream), which is a person's review.
- **Feature 122 remote packages:** `package --action add --source git:...|npm:...` now pins and fetches after an exact person fetch grant; `add --index <file> --id <id> [--version <v>]` selects an already pinned source from a bounded local index that grants nothing. Plans retain fetched snapshots for offline, digest-checked apply and record packages disabled with the pinned source; trust remains separate. UNVERIFIED: whether a particular git host permits fetch by commit, and whether `npm pack` of a registry spec runs lifecycle scripts; `--ignore-scripts` is always passed.
- **Feature 122 authoring:** `/do package <idea>` guides an idea through open contribution points and up to three questions into `doflow package --action new`, then follows its printed next steps. Checked stubs and a README live in `.doflow/package/<id>/` or `--dir`; the folder remains the author's source. The authoring loop covers edit, check, add, apply, enable and trust; every applied content change above inert needs a fresh trust line added by a person.
- **Feature 122 projection:** Package skills and agents are projected into the globally installed harnesses once a package is trusted and enabled, and removed on disable, revoke, remove, a digest change or a suspension; the session-start hook runs the check in the background.
- **Feature 122 (Extension model, local third-party packages):** `doflow package` adds a package from a local directory: `check --path` lists every finding of a package directory and writes nothing, `add --source` writes a plan and `add --plan` records the package switched off, and `enable` turns it on. A package contributes review and debate presets; they are data and run nothing. A package is refused when it carries a `settings`, `order` or `enabled` field or reuses a built-in preset id, and one whose `doflow` range excludes the running version is `incompatible` without affecting any other package or command. `disable`, `trust`, `exempt`, `revoke`, `verify` and `remove` manage it afterwards; `trust` and `exempt` print the line a person adds to `<config home>/packages/grants.jsonl`, and DoFlow never writes that file. Nothing is fetched: no package verb starts `git` or `npm`. **Downgrade limit:** recording a package writes the global lock as version 2, which an older DoFlow cannot read and refuses; `doflow package --action list` says so while the lock is version 2. Executable packages and remote sources are not part of this entry.
- **Feature 090 (Adaptive verification V2 & SDLC self-optimization):**
  - **Sound & Verb-Scoped Impact Selector (Task A.1, IC-001, IC-002):** Expands the dependency graph in `src/runtime/verification/impact.ts` to include non-test helper modules under `test/**` (`isGraphNode`), cutting false unknown-file expansions and resolving helper-mediated test suites. Implements CLI dispatch hub cutting (`bin/doflow.js`, `src/cli/index.ts`, `src/cli/runtime-commands.ts`) and lazy `handle*Command` function body scoping, creating precise verb-scoped spawn edges from CLI-spawning tests to invoked verb handlers. Non-code paths (`CHANGELOG.md`, `AGENTS.md`, `CLAUDE.md`, `docs/**`, `agent-docs/**`, `.doflow/**`) are classified as guard-covered (`isGuardCoveredPath`) when `guardDir !== null` (`test/guards/`), running the structural guard suite rather than triggering full-suite expansions. Exports `resolveTestsImportingHelper` for transitive test importer resolution with cycle termination.
  - **Progressive Verification & Targeted Selection Wiring (Task B.1, IC-003):** Adds `.test.ts` test pattern support in `src/runtime/verification/test-selection.ts` (`NODE_TEST_FILE`) and exports `formatSelectedTestPattern`. Wires `selectImpactedTests` into `VerificationEngine.resolveCommandTier` for `L1` (`LOW`) and `L2` (`MEDIUM`) `targeted-tests` tiers when `v0` is active and source files change, executing impacted tests + guards and falling back safely to broad tests (`unknown-files` or `not-scopable`).
  - **Failure-Aware Retesting & Granular Signatures (Task B.2, IC-004, IC-005):** In `src/runtime/verification/contract-runner.ts` `extractFailedFiles`, maps failure locations occurring inside `test/**` non-test helpers to importing `.test.*` files. In `src/runtime/verification/engine.ts`, enhances `failedFirstState` lookup to match by `check.name` across targeted-run pattern edits, resetting `strikes` to 0 when command hashes change. Extends `failureSignature` to incorporate sorted `failedFiles` and `failedTests` sets, preventing premature `NO_PROGRESS` recovery aborts when distinct tests fail across iterations.
  - **Historical Replay Evaluation:** Replayed across 60 historical non-merge commits (56 evaluated) with zero missed detecting tests (`missedTotal === 0`), verifying zero regression slippage.
- **Feature 120 (Primary session declaration and worker governance):**
  - **Primary Session & Probes (Phases A & B, US1, US2):** Adds `primary.harness`, `primary.model`, and `primary.onContradiction` settings keys. Session bridge hooks observe session model (`model-observations` storage) for codex, claude, antigravity, and pi (`primaryProbe.model: payload`). `doflow primary --action resolve` reports confirmed, unconfirmed, contradicted, or refused primary identity.
  - **Worker Enablement & Ordering (Phase C, US3):** Implements `workers.enabled` setting (`subset` combine, `narrow-only`), `activeWorkers`, `workerGate`, and `inSessionGate`. Dispatch loop and CLI enforce worker enablement; mid-run disabling narrows without widening; holds `workers-enabled-invalid` and `no-enabled-worker`; gaps `worker-disabled`.
  - **Per-Tier Model Bindings (Phase E, US5):** Adds `workers.models` setting (`worker-models` type, tier IDs: `light`, `standard`, `frontier`), `resolveBinding`, worker `--model` recipe capability for codex (`-m`) and antigravity (`--model`), and dispatch model recording (`model {tier, requested, source, served}`). Gaps include `binding:invalid` and `model-flag:unevidenced`.
  - **Reviewer Independence & INV-8 (Phase D, US4):** Implements authoring identities (`kind`, `harness`, `model`, `channel`) and invariant INV-8 in `core/registry/protocols.json`, ensuring headless and sequential dispatch workers never review their own work. `review --action start` outputs `authors` and `forbidden` pairs, refusing `primary-refused`. Gate-b gathers `authoring-identities` fact and denies `findings-invalid` on violation.
  - **Structural Guard & Documentation (Phase F, US6):** Guard G67 (`test/guards/primary-workers.test.ts`) verifies worker ID grammar, `workerGate` call site closure, decoupling, model defaults, and probe consistency. Updates `docs/settings.md`, `docs/reference.md`, `docs/guide.md`, `docs/architecture.md`, and changelog.
- **Feature 119 (Review and debate protocol):** `core/registry/protocols.json` holds the review and debate protocols in one place: the presets `review-deep`, `review-single`, `debate-2` and `debate-3`, the lens catalogue, `order`, `hardRoundCap` 3 and the locked invariants INV-1 to INV-7, read through one validating loader and held by guard G66. `doflow protocol --action list|resolve` prints the presets, or the protocol a run would use (exit 0 resolved, 1 refused, 2 usage), and writes nothing. `review --action start` prints and returns `protocol` (each value with its origin, plus `protocolDigest`), takes `--preset <id>` (a stricter or equal preset only; a looser one exits 1 with `preset-looser`), and reads `.doflow/gates.override.json` as roadmap gate-b does; seat counts now come from the presets (`verification.json` `reviewDepth.depths` is removed; `singleRisks` and `lightPaths` stay). `review/findings.json` may carry `protocol {id, digest}`, `author` and, per seat, `agent`, `session` and `family`; a seat with the author's agent, or with the author's non-null session, is an `independence` error (INV-1), `review.sameFamily` set to `warn` or `refuse` handles an equal known family (`same-family`) and an unknown one is `family-unverified`, `review --action check` reports a contradiction with the commit trailers or the task-attempt owners as an advisory, and the `review.run` telemetry line gains `protocol`. Roadmap gate-b also honours `review.sameFamily: refuse`. Seven settings keys are added (`review.preset`, `review.rounds`, `review.sameFamily`, `review.crossFamilyRereview`, `review.extraLenses`, `review.blockerClauses`, `debate.preset`) with a `string-list` type (each layer adds items, never removes) and an integer `max`. `doflow config schema|validate|set|unset` lists, checks, writes and removes settings per layer (`user`, `project`, `local`); it refuses security-relevant keys and `invariant.*`, applies the narrow-only rule at the project and local layers, and reports each refusal as an entry with `key`, `layer`, `code`, `message` and `allowed`. **Behaviour change:** `advice.model` is now security-relevant with a fail-safe on `advice.enabled`, so an invalid `advice.model` value in a user or project layer, including a malformed project `decision-model.json`, now turns advice off, and `doflow config list` exits 1 for it. `doflow config validate --prepared-run <file>` checks a prepared-run file (task class, `settings` entries judged as `--layer project`, `presets.review` and `presets.debate` against the preset the user, project and local settings give, with the file's own preset as the project layer, and `presets.review` against the class seat floor) and returns one entry per fault, without a harness, git, a model call or a write; the risk-policy step needs the diff and is not applied. Review seats are the `reviewer` agent, and `enforcement` in the resolved protocol reports per harness whether its read-only limit is enforced (codex, pi and antigravity are unenforced). **Review fixes:** `guard.workerDropDatabases` is security-relevant, so `config set` and `config unset` refuse it; a findings record's `protocol` is held to its preset (errors `protocol-rounds`, `protocol-seats`) and gate-b denies a record looser than a non-`auto` `review.preset`, or one with no `protocol` at all when `review.preset` is not `auto` (`protocol-missing`); the text protocol of `review --action start` and `protocol --action resolve` prints `protocol.rules` and `protocol.blocker` lines; an invalid project or local `review.*` value is unreadable (`start` and `protocol` refuse with `settings-unavailable`, `review --action check` exits 1 with `same-family-setting-unread`, gate-b fails closed); `config set` and `config unset` write under a per-file lock (`locked` after 2 s, naming the lock file and its age; a lock is never removed automatically, so a person removes a stale one; a changed file is re-validated, three tries), keep one `<file>.config.bak` and refuse a file over the reader's limit (`too-large`); `review.rounds` below the preset's `rounds.min` is refused as `not-narrower` (a note under `auto`); a preset added to `protocols.json` needs no `settings.json` or `telemetry.json` edit; a debate preset set by a layer names that layer as its origin, and an invariant may carry `kinds` (INV-6 and INV-7 apply to debates).
- **Worker billing record (maint-worker-billing):** New global-only, security-relevant settings key `workers.billing` (type `worker-billing`): an object keyed by worker id (a registry harness id), each entry exactly `{billing: free|metered, asserted: YYYY-MM-DD[, basis]}`, 1 to 16 entries, all-or-nothing. It is read only under `dispatch --billing-cap free` (the roadmap implementation envelope), once per selection pass: `free` lifts a registry `unknown` (every shipped harness declares `unknown`, G58), `metered` narrows, and a registry `metered` is never lifted. A malformed record, or one naming an id that is not a registry harness, makes every worker fail with reason `billing:record-invalid`; a project or local value is ignored (`ignored-scope`). Billing gaps carry `source` (`registry` or `user-record`), a candidate that clears the gate carries `billing`, and `dispatch --action start --billing-cap free` adds `billingRecord` to its JSON and prints `billing: <id> <free|metered> (user record, asserted <date>)` per recorded worker. Documented in `docs/guide.md`, `docs/reference.md` and `docs/settings.md`. Nothing was released.
- **Feature 118 (Agent roster):** The roster is seven agent specs: the two new ones are `delivery-lead` (plans tasks, writes worker briefs, dispatches, checks evidence, commits and merges; no product code) and `reviewer` (reviews a change it did not write). Every workflow stage in `core/registry/workflows.json` carries a required `agent` (lowercase kebab-case, checked in `src/runtime/workflow-engine.ts`): `feature` planning and implementation and `operations` state-check and execution are bound to `delivery-lead`, every review stage to `reviewer`. The `current` object that `doflow orchestrate` `start`, `status` and `handoff` print carries the stage's `agent` (`null` for a gate, and for a run journalled before the binding until it is restarted). Each spec's frontmatter declares `access: read-only|write`; only `reviewer` is `read-only`, the other six are `write`. The key is never projected under that name into any file of any harness (Codex Markdown agents go through a `codex-agents` transform that strips it); each harness turns it into its own limit keys. Each harness in `core/registry/harnesses.json` gains `agentLimits.readOnly` (`native` with the `apply` keys the adapter writes into a `read-only` agent file, or `unenforced` with a reason; every `evidence` entry is a non-blank http(s) URL) and `orchestration.nest`, a sixth operation (whether a subagent can start a subagent; `supported` on Claude, Copilot and Antigravity, `unsupported` on Gemini and Pi, `unknown` on Codex, OpenCode and Kiro, all falling back to `sequential`). **Installed output changes:** Claude, Copilot, Codex Markdown and Antigravity agent files go through a transform, and the `reviewer` carries the harness's limit keys (Claude `disallowedTools`; Copilot, Gemini and Kiro a `tools` list; OpenCode a `permission` block with `edit` and `bash` denied); a `write` spec carries no limit key on any harness and Kiro's `tools` stays `["*"]`; the Kiro install holds seven specialists plus the `doflow` agent. Codex keeps its hand-written TOMLs, one per spec, and only `reviewer.toml` writes `sandbox_mode = "read-only"`, but the vendor documentation says that key does not override the parent session, so the Codex, Pi and Antigravity limits are recorded `unenforced`. **Behaviour change:** `spec-analyst`, `system-architect`, `quality-guardian` and `research-writer` are `write`, so on OpenCode they no longer carry the `edit` and `bash` deny, and their Codex TOMLs no longer carry `sandbox_mode = "read-only"`; "no product code" (`delivery-lead`) and "tests only" (`quality-guardian`) are stated in the specs and hold by discipline, with no limit enforcing them. The dispatch review hold (`REVIEW_OWNERS`) is now `reviewer`, not `quality-guardian`, so a `quality-guardian` task at tier `standard` may step to the next rung under `--fallback auto`, `reviewer` never steps, and `delivery-lead` and `reviewer` are `frontier` in `dispatchTiers.byOwner`. `doflow plan-check` gains the warning `review-owner <id> 'quality-guardian'` for a `quality-guardian` task at tier `frontier` (one trailing parenthetical on the owner is ignored for this warning only; claim matching stays exact, followup FU-ep096r); the text line lists warnings (`; warnings: ...`) for an ok plan and for a plan with problems, and exit codes are unchanged. Agent specs are standalone: neither a shared spec nor a Codex TOML names a DoFlow verb, a `doflow <verb>` command, a state path, a record, a trailer or `DoFlow-Row` line, or a chain artifact name, apart from one hook line per spec and `core-implementer`'s five optional lines (an exact-line exception that fails when stale); the procedure lives in the stage skills. Guards G63 (`agent-roster.test.js`: binding, projection, no limit key on a `write` spec, and name-list parity) and G64 (`agent-budget.test.js`: at most 7 specs, 160 characters per description, 1,000 in all, `access` declared, the standalone scan). **Not verified:** the vendor limit keys and tool names for Gemini, Copilot and Kiro (`tools` lists) and the OpenCode `permission` keys were read from vendor documentation only (`checked: docs`) and never run against the live CLIs; the docs name `bash` as OpenCode's permission key, so FU-v4p417 stays open for the live check only; the Kiro `read`, `shell` and `web` categories are the CLI V3 vocabulary, a 2.x CLI also accepts `read` and `shell`, and only `web` is V3-only, so the list may be only partly recognised there; open followups FU-cqmhg8, FU-v4p417 and FU-q2pwes. **Known limits:** the `reviewer` runs without MCP tools on Gemini, Copilot and Kiro, because DoFlow does not project MCP selectors in 118: the vendors document per-server selectors and the servers DoFlow installs are listed in `core/registry/mcp.json`, but the global wildcards would also open write-capable MCP tools, and restoring per-server selectors for DoFlow's own servers is followup FU-83yxjr (the selector forms are in `docs/reference.md`); a Codex TOML that is no longer in the roster is not pruned on a downgrade (FU-gb1xhy), and `model` and `effort` reach the Copilot and Antigravity files (FU-zgnz9z), both existing behaviour.
- **Feature 095b (Review depth and verify precondition):** `doflow review --action start [--slug <name>] [--base <ref>] [--json]` checks that `HEAD` has a clean-tree verify PASS (the rule gate-b applies: `verify-missing`, `verify-not-pass`, `verify-flaky`, plus `tree-dirty`) and decides the review depth in one call. Exit 0 when ok or not applicable (`no-feature`, `no-run`, `class-exempt`), 1 when refused or when a run record cannot be read, 2 on usage; it writes no file and no telemetry line and never prompts. The depth rule is data: the new `reviewDepth` block in `core/registry/verification.json` (seats per depth, `singleRisks`, `lightPaths`) gives `single` only for a change confined to the light paths at a `singleRisks` risk, else `deep`, and the class's gate-b `minSeats` can raise the seat count; with the `advice` setting on, the `review-depth` advice kind can raise `single` to `deep` and never lower it. `review/findings.json` gains optional `depth` and `risk` (advisory `depth-unmet:<depth>` when the record has fewer seats than its depth), and the `review.run` telemetry line gains `depth`, `risk` and `head`. The roadmap loop applies gate-b's verify rule before it issues the review envelope and holds a failing row as `denied` at step `review`, spending no review seats. `bench review-miss corpus|lint|grade|noise|report` is an offline suite that scores whether a reviewer re-finds defects that earlier reviews found and later fixes confirmed; cases regenerate from the review records and are never edited by hand, and no verb calls a model. Guard G62 holds `do-code-review` to naming the verb and keeps every single-depth rule out of `core/shared/`. When the run or the active feature is uncertain (more than one run for the slug, an unreadable run or record, a run store or folder that cannot be listed, a flat run file that cannot be read and so cannot be ruled out as the slug's, a task class the workflows data does not know, a feature that cannot be resolved), `review --action start` exits 1 with `run-ambiguous`, `run-unreadable`, `records-unreadable`, `class-unknown` or `feature-unresolved`, no seats and `applicable: null`; only a resolver answer of `no-active-feature` (or no answer) is `no-feature` and exit 0, and any other resolver error or a feature slug that is not a plain name is `feature-unresolved`; an empty changed-path list is an unknown scope and gets `deep`. A runtime without this feature rejects a `review/findings.json` that carries `depth` or `risk` (`findings-invalid`, it fails closed), so install the runtime and the skills together. The paid scored runs and the noise band over them are the user's own.
- **Feature 117 (Behavioral verification, Phase B pilot):** Test-side only; no runtime code changes. `test/explore/ledger-sampler.js` is an opt-in seeded sampler outside `npm test`: it gates two real child processes per fs call against the task-attempt ledger, checks each schedule's acknowledged responses and final record against a hand-written sequential model, and exits 0 (every schedule completed, no violation within the bounds; not a proof), 1 (violation, with a replay string), 2 (usage) or 3 (any incomplete schedule, a kill switch, an interrupt, an unwritable report or a swapped-in sampling oracle; never a pass). `test/state/ledger-lock-race.test.js` adds three regressions for the stale-lock defect FU-8acds5 (a lost acknowledged finish, a resurrected cancel, two claims granted token 1), each reproduced under the fault assumption that a lock holder pauses longer than the 10 s stale age (or the clock jumps forward that far), on the runtime of develop `46df3b6c` and also without the gate by stopping a real holder with SIGSTOP; they were registered `todo` until the lock fix (Phase C, under Fixed) and are now required, with required completion checks, a gate self-test, oracle negative controls and a safeguard that fails when a marker outlives its settled followup.
- **Feature 087b (Docs site rework):** The docs site has five sections (Home, Get started, Use DoFlow, Reference, Contributing), a Settings page, and redirect stubs for the retired Overview and Refactor plan pages; `mkdocs.yml` validates omitted files, absolute and unrecognized links and anchors under `--strict`. `src/release/docs-blocks.ts` (`npm run docs:blocks`) writes or checks the generated tables (capability matrix, the two coverage matrices, task classes, settings keys, a command index from both help texts) and `docs/llms.txt` from the registries and nav; guard G61 fails when (a) a generated block or `docs/llms.txt` differs from what the generator renders; (b) a `BEGIN GENERATED`/`END GENERATED` marker on any docs page is not registered to that page, unpaired or nested; (c) a docs page is neither in the nav nor a redirect stub of the fixed shape; (d) a `doflow` or `doflow-run` verb a nav page names in a code span or code fence is not in that command's help; (e) `mkdocs.yml`'s `validation` block is not in block style with its four keys at `warn`; (f) an action in `docs.yml` is below its floor (checkout v7, setup-python v7, configure-pages v6, upload-pages-artifact v5, deploy-pages v5) or below the same action in another workflow; (g) `docs/llms.txt` exceeds 4,096 bytes. Every nav page's claims were audited against the code and the false claims the audit found were corrected; open followups FU-7bnh0m, FU-8wr394, FU-3mr2gz and FU-gx7grh remain. `docs.yml` uses checkout v7, setup-python v7, configure-pages v6, upload-pages-artifact v5 and deploy-pages v5. The site is published by `docs.yml` on a push to `main` that touches `docs/`, `mkdocs.yml`, `requirements.txt` or the workflow itself, or on a manual `workflow_dispatch` run.
- **Feature 106 (Model fallback ladder):** A failed dispatch is class `quota` only when its masked summary matches a harness's registry-declared `quotaSignals`; codex signals (`rate limit`, `usage limit`, `quota exceeded`, `too many requests`, `resource_exhausted`) remain `basis: unverified`, so fallback output says `signals unverified` until backed by a real transcript. Quota releases the 080 attempt, so it does not count toward the 082 repeat-to-BLOCKED rule, but it still spends one task-budget attempt; the quota-ed harness is exhausted run-wide. `--fallback off|ask|auto` is available on `start` and `resume`, and `--ladder <id>[,<id>…]` on `start` accepts registry harness ids once each, at most 8, without `--harness`; otherwise registry order applies. `dispatch.fallback` accepts `off` or `ask`, defaults to `ask`, and `auto` never takes effect from settings: a user-scope file naming `auto` is invalid and the fail-safe `off` applies, a project or local file naming it is ignored and the other layers decide (default `ask`); project settings may only narrow it to `off`. Ask holds with the next rung proposed, off holds without a proposal, and auto steps light and standard work. Every move off a quota-ed rung goes through these rules, including a move to an earlier rung that became eligible again. A task whose line says `tier: frontier`, a frontier-tier owner, `quality-guardian` and unknown owners never step; no remaining rung holds `ladder-exhausted` and never falls back to `sequential`. Holds do not wait or re-admit tasks: they appear as decide-phase gaps with cause `quota`; the run ends blocked when nothing else can progress. `resume --fallback auto` accepts each pending quota proposal once, bound to the proposed rung (if that rung is no longer the next one the task is held again with a new proposal), and leaves the run's mode unchanged; `off|ask` sets the mode and withdraws accepted proposals. Non-quota holds persist until the task succeeds outside dispatch via `task-attempt`, after which they no longer block completion. Quota, step and hold events print on `step` and `run`, are retained in `fallback.events` (newest 200, older counted in `eventsDropped`), and quota/step events are copied to the dispatch record; inspect text prints each hold and inspect JSON includes `fallback`. This changes 082's failure-class contract for quota only; other failure classes are unchanged.
- **Feature 095 (Review convergence, 095a):** `review/findings.json` schema 1 gains optional `rounds` and per-finding `origin`/`preExistingAt`/`escapedFrom`, `verification`/`verifiedBy` (a verifier must not be a seat that reported the finding; ids compared after NFKC, removal of invisible and format characters, dash unification, trim and case folding), `bugClass`/`sweep`, and `acceptedAs` (on user-accepted); the validator moved to `src/runtime/review/findings.ts` (`gates.ts` re-exports it); new `doflow review --action check [--slug|--path] [--json]`, which reads the record and writes only one counts-only `review.run` telemetry line (exit 0 valid, 1 invalid/missing, 2 usage; `preExistingAt` must be an ancestor of `reviewedHead`; advisories `unverified-blocker`, `round-cap` at 3, `bug-class-open`, `ancestry-unchecked`); new counts-only telemetry kind `review.run`; do-code-review names the fields, runs the check before its handoff, re-reviews only `reviewedHead..new head` and asks for an approach rethink at round 3. Gate-b behaviour is unchanged: no predicate reads the new fields, and every record valid before stays valid unless it puts an out-of-vocabulary value in a newly reserved key.
- **Feature 092 (Console API prerequisites):** Adds `orchestrate --action list` and `revision` in run snapshots; the `DOFLOW_UPKEEP=off` switch (every upkeep moment, after-verb, verify and install), `store-migration-pending` refusal and doctor note; and the tightened G45.5 guard. `list` shows one row per run (the copy `status` reads), never follows a symbolic link or blocks on a FIFO, and refuses every flag another action reads; `list` and `status` from a linked worktree no longer move records.
- **Feature 089 (Evidence-aware verification V1, reuse first):** `verify` can answer an L1 or L2 check from a recorded PASS instead of running it again. It ships off: writing `{"schema":1,"verify.reuse":"on"}` into `<config home>/settings.json` (global-only, default `off`; `config set` is not supported) turns it on, and `DOFLOW_VERIFY_REUSE=off` can only turn it off. Every level stores a PASS in the new `verification-reuse` store (`.doflow/state/verification/reuse`, newest 400, 2 days); a lookup refuses a record older than 24 hours, and L3 (HIGH or CRITICAL) always executes. The check key moves to payload version 2: it now also covers the sorted names of ignored entries, the bytes of the declared ignored inputs (`policy.reuse.ignoredInputs` in `core/registry/verification.json`) and the identity of `node` and of the command's first word on `PATH`, and a stored excerpt is bounded to 2,200 characters. A reused check is labelled `reused {ref, recordedAt}` in the report, its telemetry says `shared: "reused"`, and the run record gains a `reused` count before `reportSha256` only when reuse is on. A stored PASS is written only when the key's inputs are unchanged after the check ran, any executed non-PASS removes the stored PASS of its key while reuse is on, and the report counts gain `checksReused` (additive) with a `(R reused, not executed)` text label. Residual risk: Reuse trusts the key, and the key does not see: network, time, external services or flaky tests; files outside the repository, such as `~/.npmrc`, the global git config or `<config home>` files; the contents of an ignored directory whose name is unchanged (`dist/`, `node_modules/`); ignored inputs other than those declared, which are read only at the git root, so a subpackage `.env` is not seen; untracked files under `.doflow/`; and the dependencies of a wrapper (`npm run`, `npx`, `env`, `cd … &&`). A check whose command the key cannot parse safely (quotes, escapes, `$`, an inline `PATH=`), or that links to a directory outside the repository, is never reused. A check that changes the files it reads is never stored. Reusing a producer check (a build) skips its side effects, so a later check that executes may fail spuriously. An executed failure removes the stored PASS only while reuse is on, so a PASS stored while reuse was on can be reused for up to 24 hours after reuse is switched on again, even if a FAIL ran in between with reuse off. Use reuse only for deterministic checks. The 24-hour limit and the off default bound the rest. `npm run bench -- impact-replay [--rev <ref>] [--commits <n>] [--json] [--out <path>]` replays past commits offline (scratch `git archive` exports, no model call) and prints `insufficient-data`, `keep-off` or `selection-candidate`; its detecting set is a lower bound, the verdict enables nothing, and test selection is not wired into `verify`. See [Reuse of a recorded PASS](docs/reference.md#reuse-of-a-recorded-pass).
- **Feature 107-B (Guidance parity across harnesses):** Every harness now loads the same core guidance set, `DOFLOW_CORE.md` and the files it imports (7 files, 9,975 B), and nothing more, before the user types. **Installed output changes:** Kiro steering (`.kiro/steering/`) holds those 7 files instead of the whole guidance tree (27 files before); Copilot instructions hold the same 7 as `*.instructions.md` under an `applyTo: '**'` header, with the four rule files moved from `instructions/` to `instructions/rules/`; Antigravity `.agents/rules/` holds the 7 files flat (it held the 4 rule files), each under `trigger: always_on` front-matter, without which Antigravity discards a rules file (the `antigravity-always-on-rules` transform). The full tree stays in `.doflow/guidance` for on-demand reads. `doflow update` migrates existing installs: it removes the files the new projections no longer produce, keeps a file you edited (with one `kept hand-edited` notice) and leaves files of your own. The prose pointer that Codex, OpenCode, Pi, Copilot and Antigravity receive now tells the agent to read the core set unless it is already in its instructions, and other guidance files only when a skill names them; its guidance path is filled per scope (an absolute path under the home directory at global scope, `.doflow/guidance` at project scope), which fixes the global pointer path (FU-53rmvt). The core-set walk is the new `guidance-manifest` selector (`select` on a copy-tree projection, plus a `flat` layout); it refuses an import that leaves the guidance root, is absolute or is a symlink, and fails on a dangling import that is not generated (`MCP_INDEX.md` stays exempt). Shipped skill prose says "the question tool" where it named `AskUserQuestion`. Guards: G13 gains a per-harness parity check (each harness within the core set plus 1,024 B, measured through the registered selector and the rendered pointer, with controls for a dropped core file, an unselected tree and a ninth harness) and G24 a harness-only tool-name check and a doubled-determiner check, replacing one literal pair tied to the old pointer text. Global Antigravity and Copilot instruction files are not written (documented, not new). Verified once: a Codex run (`gpt-6-luna`, codex-cli 0.163.0) read all 7 core files and no other guidance file before answering. Not verified: that `agy` loads the always_on rules (the vendor page states it; no `agy` run was made), and pointer-following on Pi and OpenCode (no trace run).
- **Feature 115 (Parallel execution model):** `doflow plan-check <plan path> [--json]` prints the one plan verdict (`planVerdict`) that the task-attempt ledger and the roadmap facts now also take, so the three no longer judge a plan separately; it is read-only and exits 0 when ok, 1 on problems and 2 on a usage error or an unreadable file. `validate` calls it for each `plan.md` and reports every problem under the new rule `task-graph`, and the plan template's example task lines carry the `acceptance:` key. `doflow slot --action run|list|release` is a named, machine-wide queue with one holder per name: `slot run --name <name> [--timeout <s>] [--no-wait] -- <command>` waits its turn, runs the command with `DOFLOW_SLOT` set and exits with its code, or exits 75 when busy or timed out; `release` refuses a live holder and the verb never signals a process other than its own child; no verb takes a slot by itself. Its files live in the new `slots-user` store (`~/.doflow/state/slots`, newest 64, 30 days). `doflow-run paths --json` gains `feature_root`, the checkout that holds the feature folder, which `validate`, `render-audit` and the `decision` verb now use, and the freshness hash of a relative evidence locator is taken in the checkout the verb runs in. **Behaviour change:** run from a linked worktree, per-task records (evidence, claims, readiness, research requests, outcomes, delivery and orchestration runs) are now always read and written in the main checkout, including for projects that track `agent-docs/`; before, that happened only when the worktree lacked the feature folder. `context-emit` keeps its delivery record there too. Records a worktree already holds are moved to the main checkout by one locked sweep on every such call, whatever task it names; `store-conflict` (exit 2) now covers the whole sweep and names every pair that differs, is a link or is one file, and the files already moved stay moved. A DoFlow sandbox checkout keeps its own store. **Behaviour change:** every task id other than its feature's slug is now kept under `<store>/<slug>/` whenever a feature slug resolves (`--slug`, else the branch's), with or without a decision register, the orchestration run included (`orchestration/<slug>/<task>.json`); so new records of features without a register get a namespaced path, while their flat records stay readable in place and the first write lands in the namespace. The edit hook (and `verify`) read the main checkout's readiness record first from a linked worktree and refuse when the worktree holds a copy with other bytes. On POSIX, `slot run` starts the command through an `sh` exec wrapper only after its slot is durably recorded: the command exits 125 without running when the runner dies before the start, and a command that cannot be run reports `sh`'s exit 127 message. `plan-check` runs no storage upkeep. Features 066 to 071 now report `no-tasks` in `validate`. See [Where a task's records live](docs/reference.md#where-a-tasks-records-live). Nothing is released.
- **Feature 114 (Program mode in /do):** `/do program <goal>` (or an ask larger than one feature) enters program mode to research a programme-sized goal over up to 6 sub-questions, offer candidate roadmap shapes, write a roadmap draft, and check it with `roadmap seed --action check`; it operates in hand-over mode only, never writing the roadmap, never running the land command, and never delegating landing to a subagent or autopilot. `seed --action check` prints `land`, the command the person runs to land a clean draft (`--json` key `land`, last key; text line 2 `land (person only): ...`; a string only for `check` with `ok` true and every row sharing one `change`, `apply` for adds and `amend` for amends; otherwise `null`; also `null`, with no `land` line, when the root or draft path holds a control character: U+0000-U+001F, U+007F, U+2028 or U+2029). A missing `agent-docs/roadmap/rows.json` (`ENOENT` only) is read as an empty store on `check`, `apply`, and `amend` (`seed.sha256: null`, text line 1 ends `, store absent`), `apply` creates the directory, store, and table, and `amend` reports `row-not-found`; any other read error still exits 2. `--depth deep` now points at program mode (`references/program_mode.md`), replacing the Epic hierarchy. Bench cases `do/6` (`programme-ask-proposes-program-mode`) and `do/7` (`single-feature-ask-skips-program-mode`) are appended to `bench/do/evals.json` (baseline not captured). The G13 research rail is raised from 35,302 B to 37,840 B.
- **Feature 113 (Roadmap seed validator):** `doflow roadmap seed --action check|apply|amend --draft <path> [--json]` validates a draft of roadmap rows (`{schema:1, rows:[...]}`) against `agent-docs/roadmap/rows.json` and, for `apply` (add rows) and `amend` (replace rows not yet started), writes the store and `ROADMAP.md` by temp file and rename under the roadmap lease. Exit 0 clean or written, 1 finding or refusal, 2 usage; the result is one schema 1 JSON object or a text form capped at 12 lines, with write-set overlaps and rows that run alone listed. `apply` and `amend` refuse `needs-person` unless autopilot is verifiably off for the config home (a fail-closed seed switch reader, `readSeedSwitch`, that ignores `DOFLOW_AUTOPILOT_ENABLED` and refuses on any doubt) and `lease-held` while a loop step holds the lease; a static guard keeps the autopilot code away from the verb, which is a proxy for person-only, not proof of who ran it. A relative `--draft` resolves against the current directory and the optional `<project>` positional only locates the store. A `writeSet` entry must be a canonical repo-relative path, the store must carry `schema` 1, the validator is total on adversarial input, text output escapes line breaks to keep the 12-line cap, and a failed write removes its temp file. The store validator is tighter and `render --check` reports the same codes: the store now rejects an unknown `class` (`class-unknown`), a `needs` cycle (`needs-cycle`), unknown keys (`seed-unknown-key`) and malformed fields (`seed-invalid`), and a seed file that is not valid JSON is `seed-invalid-json`; the current store passes every rule. `needs-person` joins the closed `denyReasons` list. Guards G54 (seed person-only clause) and G57 (new store-rule fixtures and the `SEED_RULES` documentation clause) are extended; no guard file is added.
- **Feature 096 (Eval noise floor):** `bench noise --iterations <a,b[,c...]> [--out <file>] [--json]` measures eval noise floor over k baseline repeats (A/A range), verifying that iterations share model, commit and case set, and re-running programmatic grading twice in memory to check grader stability. `grade` classifies infrastructure statuses (`timeout`, `api-error`, `truncated`) and derives the `no-output` infra class when no transcript, `routing.json`, or `outputs/` artifact exists; `no-output` is not a `run_status` value. With-skill runs whose skill source is not `verified` are excluded as `source-unverified`. `bench report --iteration <a[,b...]> [--noise <file>] [--decision-out <file>]` requires candidate stamps with `model` and `sourceAt`, and checks that candidate, noise artifact, baseline and config models agree and that the noise artifact case set matches `baseline.json`. It evaluates gains against the measured noise band across corpus, train and heldout scopes with a 95% bootstrap confidence interval, reporting structured decisions (`gain-above-noise`, `within-noise`, `regression`, `inconclusive`), merge recommendations (`merge-candidate`, `do-not-merge`), and overfit detection (`overfitSuspected`; `null` when heldout is inconclusive). Guard G60 (`eval-noise.test.js`) verifies decision and noise-artifact consistency and closed vocabularies across tracked JSON, documentation and code. No band is committed.
- **Feature 097 (Agentic baseline, offline stage 1):** `bench agentic plan|execute|grade|noise|report` compares two arms on the same codex worker, which differ only in the retrieve paragraph and one PATH shim, over 20 tasks (12 train, 8 heldout); results go through the 096 band and decision. `execute` refuses without `--cap` (the per-command projected ceiling plus at most one run's overshoot). Each run gets a 0700 temporary home that holds only `auth.json`, removed after each run and on signals; each iteration holds a lock; spend is summed per turn, and an unknown or incomplete run counts at the per-run maximum. Heldout isolation is by detection only. No paid call has been made: the paid capture, Node 24 and the real worker behaviour are not reached.
- **Feature 104 (Design ideation research):** Feature discovery (`/do-brainstorm`) and design (`/do-design`) run a bounded ideation-research pass. A new `ideation` research-request reason exists, and an open ideation request holds the stage until it is resolved; the protocol is in `do-document/references/embedded-research.md`. Two bench cases were added as pending (not run).
- **Feature 108 (Roadmap loop):** `doflow roadmap --action render|status|next|audit` is a session-driven runner that does at most one step per call (pick, gate, merge, render or cleanup) or returns a `perform` envelope for a skill stage, with the closed outcomes `acted`, `perform`, `idle`, `denied`, `blocked` and `stopped`. The roadmap seed is `agent-docs/roadmap/rows.json` (identity, `needs`, class, write set, `requires`, optional `hold`); status is derived from git, and `render --check` reports drift. Gate policy is data in `core/registry/gates.json` (per-class predicates, protected paths, limits and a closed `denyReasons` list); a project override can only narrow it. `orchestrate --action decide-gate --policy <gate>` evaluates it from develop's committed head and records the decider `autopilot` (a new reserved `policy` decision channel) with the policy digest and the inputs; a deny leaves the gate pending, and it refuses `--decision`, `--forced` and any caller-named decider. Approved rows merge by git plumbing (`merge-tree`, `commit-tree`, `merge --ff-only`) with crash repair and `DoFlow-Row` and `DoFlow-Policy` trailers; the lifecycle status accepts the `DoFlow-Row` trailer as merge evidence. `verify --action report` appends a head-bound run record, `review/findings.json` (schema 1) is the do-code-review output contract the gate reads, and `dispatch --action start --billing-cap free` restricts a run to workers whose registry `billing` is `free` (every shipped harness declares `unknown`). The kill switch `autopilot.enabled` ships `off` (global-only; `DOFLOW_AUTOPILOT_ENABLED` and the `autopilot/off` sentinel can only turn it off). Review hardening: the kill switch fails closed (an unreadable sentinel counts as set, and the switch is read before every mutating act), cleanup proves the branch tip is on develop before it removes anything, autopilot cannot accept a blocker as `user-accepted`, and a plan with a `doflow-verification` block is denied at gate-a and gate-b. Nothing in the loop pushes, tags, publishes or installs. Guards G53 (roadmap git verbs), G54 (roadmap imports and spawns), G55 (gate vocabulary), G56 (decider channels), G57 (render check), G58 (worker billing) and G59 (review findings contract).
- **Feature 088b (Verification baseline V0; the 088 telemetry contract, hook lines, trace spans and `--paired-env` shipped in 2.0.0-beta.6):** Claude `post-shell-observe.sh` records tool runtime in `tool_duration_ms` (with `duration_ms:null`), verification levels L0–L3 and the `level` key in `verify.run`, V0 flag (`DOFLOW_VERIFY_V0=off` and sentinel `<config>/verify-v0.off`, recorded in `verify.run.v0`), failed-first execution order from file digests (`verification-v0` store), in-flight dedup with run-lock link primitive (shared leader/follower roles, bounded output excerpts in the in-flight store with a short TTL of about 2 minutes), `bench verify-baseline` entry over recorded snapshots, and controlled-loop baseline shown as observed, not a result: "verdict not yet derivable" (1 of 5 loops, 1 of 2 harnesses).
- **Feature 109 (Worker eligibility):** `worker --action evidence` records harness capability evidence from free CLI checks (`--checks <path>`) or completed worker runs (`--worker-run <w-id>`) into `core/worker-evidence/<harness>/` (FU-c1ydm1).
- **Feature 085a:** `release:rehearse` exercises release checks in an isolated clone and includes
  the `plantuml` and `raw-ts` seeded-fault modes. Preflight adds `stable-allowed`
  (`--allow-stable`), `version-ahead`, `changelog-names-merges`, and `tag-at-head`
  (`--tag-pushed`). Guards G50 (bare imports) and G51 (release-workflow rules) have negative
  controls.
- **Feature 091 (Trace analysis and OTLP export):** `doflow trace analyze` (three detectors: latency hotspots, redundant verification, retry loops; `--emit evidence|followups`; context section per session; exit 1 on a finding), opt-in `doflow trace export --otlp-http` (OTLP/HTTP JSON only, env vars OTEL_EXPORTER_OTLP_[TRACES_]ENDPOINT/HEADERS/TIMEOUT, empty counts as unset, at most 20 requests of 512 spans, `--dry-run` sends nothing; never prints endpoint, headers or bodies), no content capture, exported span ids are remapped at export time from payload values only (no local identifier is an input), `tool_call_id` is the only identifier exported raw, the three hook keys `emit_reason`, `emit_bytes`, `emit_digest` (digest is local, never exported), the real collector check is not done (user-run).

### Changed
- **Feature 107-C (Guidance rebalance):** the guidance rebalance removes the dead question fallback, anchors skill invariants, and tightens the G13 budget.
- **Feature 123 (Tests and bench in TypeScript):** the test and bench TypeScript migration is complete.
- **Feature 124 (context7 at every library-fact stage):** stages that state library facts now name the context7 server, and `doc_quality_checker.py` gains an advisory check for uncited vendor claims.
- **Row 134 (constitution MUST gate):** the Constitution Check is no longer advisory. `plan.md` §2 records one `| Principle | Tier | Result | How |` row per principle, and `orchestrate` handoff or `complete-stage` of the `do-plan` stage refuses a MUST principle marked FAIL or without a row, as does a `catch-up` that would backfill that stage; the roadmap loop records the refusal as `denied: plan-exit-refused` and keeps the row at planning. Each refusal names the principle and the unblock: revise the plan, or a person amends the constitution with `/do-constitution`. No waiver exists, and a headless run gets the refusal, never a prompt. A SHOULD FAIL is one note. Every base principle is MUST (`CONSTITUTION_BASE.md` 1.1.0); a tier-2 principle is MUST unless it says `**Tier:** SHOULD`. A plan written before this change needs the table before its planning stage can complete. Only visible Markdown counts (a table or an id in a fence or an HTML comment does not), a table needs its separator row, an overlay with no `## Principles` section or a duplicate id refuses naming the file, an overlay that downgrades a base MUST prints one note with its version, and an installed runtime reads the base from its guidance tree.
- **Row 134 (plan self-review, red flags, clarify coverage):** do-plan step 9 is a self-review that runs `plan-check`, which now prints `findings` with `path:line`: requirement ids the plan never names, placeholder lines, and the constitution rows. Its `ok` and exit code stay the task-graph verdict. do-diagnose gains a Red Flags table from the recorded bench failure `do-diagnose/1`. The brainstorm round log ends with a Clear / Partial / Missing / Deferred line per requirement area.
- **Row 131 (trigger-only descriptions):** the `do-execute-plan` and `do-flow` descriptions now say when to use each skill and when to skip it, not how it works (515 and 518 characters down to 368 and 494); `do-flow` names a single phase as a skip case.
- **Row 131 (skill headroom):** do-execute-plan, do-brainstorm and do-code-review move step detail into their own `references/` files (`state_checkpoint.md`, `intent_seed.md`, `round_log.md`, `handoff_branches.md`, `tools.md`, and new sections of four existing ones), each behind a one-line pointer, and now sit at 15,916 B, 15,295 B and 15,496 B against the 20,000 B G22 cap.
- **Row 130 (flags out of the core):** `FLAGS.md` is gone from the always-on set. Its rules (user input beats auto-detection, the `argument-hint` contract, the shared flags `--depth` and `--type`) and one sentence keeping all four runtime behaviours (a source-editing stage graded against its class contract first, a failed verification classified and retried under the runtime's bound, every call recorded and read back, a need routed to a healthy provider), each with its own `rules.json` row, sit in a `## Flags and runtime` section of `rules/RULES.md`; `--focus` is documented only in `do-diagnose`, which already owned it. G4 now reads that section and fails when the always-loaded set names any single-skill flag. The generated `MCP_INDEX.md` is unchanged.
- **Row 130 (guidance core trim):** the four always-on rule files `rules/RULE_01_SAFETY.md` … `RULE_04_QUESTIONS.md` are one `rules/RULES.md` with `## RULE_01` … `## RULE_04` sections, so every harness loads one rules file instead of four (Antigravity `.agents/rules/`, Kiro steering and Copilot `instructions/rules/` each hold one file fewer per rule). Two clauses that restated `PRINCIPLES.md` are gone ("Validate before execution, verify after", the loop; "evidence-based claims only", the core directive); every other rule sentence is kept. `doflow update` removes the four old files, and `FLAGS.md`, from an existing install, including one whose shared `.doflow/guidance` rows belong to a harness the run does not update (a v1.14.1 claude+pi install updated with `-t pi`): the orphan prune that already covered the runtime trees now also judges the shared guidance tree, deleting a retired file only when its bytes match what DoFlow recorded and keeping and naming one a user edited.
- **FU-qrg45y (advice from the orchestrator path):** `/do` now documents the optional `advise` second opinion at its decision points: `tier` before handing a package to a worker, `mcp-need` at capability routing, and `followup-triage` per pending follow-up in `/do maintain`, each with its `advise --action outcome` line (`task-class` is asked by `classify` and `review-depth` by `review --action start`, so they need no skill step). New guard G31.4 fails when a registered advice kind has neither a runtime ask nor a call site in a fenced bash block with an outcome line, and ignores comments and prose; `do-test`'s outcome command moved into a bash block for it. The call templates live in `core/shared/skills/do/references/advice_calls.md`, with one pointer line at each decision point. The `research` loaded-context rail rises to 38,900 B for the added text (measured 38,864 B; G13 counts a named reference in full).
- **maint-thin (thin defaults):** `review.preset` now defaults to `review-single` (1 seat, 1 round); `auto`, `review-deep` and `review.rounds` stay available and narrow-only still stops a project from going thinner than its user. The gate-b seat floor (`minSeats: 2`) binds unless autopilot is verifiably off (an uncertain switch binds it); a person-attended review follows the preset. A `review.preset` this install does not have blocks the review (`settings-unavailable`). `team.writerCap` defaults to 1. `roadmap seed apply|amend` no longer refuses while autopilot is on: the rows land `proposed`, autopilot skips them (`row-proposed`), and the new person-only `doflow roadmap promote <id...>` makes them ready; it needs an interactive terminal (`needs-person-tty`) and autopilot verifiably off. The pre-implementation gate's ignored-path skip never covers `.doflow/` or `agent-docs/doflow/`, so an edit cannot forge a readiness record. Readiness: the pre-implementation gate skips gitignored paths, `readiness` carries scope, verification plan and invariants from the last record, a directory locator is refused, and `evidence --action retire --stale` retires stale evidence. The debate default is unchanged.
- **BREAKING: Node 24.22.1 or newer is required; Node 22 is dropped (maint-node24-floor).** `engines.node` is `>=24.22.1` (it was `^22.18.0 || >=24.3.0`), the 2026-10-21 Node 24 security release (CVE-2026-111497). `doflow` exits 2 with `doflow: Node <version> is not supported; doflow needs Node >=24.22.1 (Node 22 and Node 24 before 24.22.1 are no longer supported).` on an older runtime, before it loads any module; Node 23, 24.3 to 24.21 and a prerelease of 24.22.1 are refused the same way; Node 25 and later are accepted. Upgrade Node before installing or updating DoFlow. `doflow doctor` now adds a warning (never a finding, exit code unchanged) when the running Node is below the patched release of its line, 24.22.1 or 26.12.1, naming the CVE (a line without a known patched release, such as 25 or 27, gets no warning). Every Node pin in `.github/workflows` is exactly `24.22.1` (a bare `24` resolves to the runner's cached 24.x, which can be older than the floor and is refused by `doflow`): the `cross-os-tests.yml` matrix, `shell-suites`, `drift.yml` and every `release.yml` job. Release rule R11 and guard G51 require every workflow pin and the `docs/reference.md` rehearsal command to equal the `engines.node` floor, and the beta-cut rehearsal (`rehearse --node`) needs that Node exactly. The docs (setup, quickstart, reference, llms.txt) state the new range, and guard G49 now also rejects a page that claims a Node 22 floor. The Node 22.18 to 24.2 wording in the setup page and the Node 22 comments are gone. Evidence: `test/e2e/node-floor-guard.test.js` (versions 22.18.0 to 24.22.0 refused, 24.22.1 and later accepted, red on the base), `test/runtime/doctor-node.test.js`.
- **Feature 095b (Review depth and verify precondition):** `/do-code-review` runs `review --action start` before any other review step and stops on exit 1; it takes the seat count from the result instead of a prose rule, and `MODEL_SELECTION.md` points to the verb. The verify run record (`.doflow/state/verification/runs/<taskId>.jsonl`) gains `risk` after `verdict` (the report's risk level; schema stays 1, and readers and gate-b ignore a missing one). The `review-depth` advice kind is now asked by the `review` verb (`askedBy`), and its static answer is the depth rule.
- **Feature 116 (PreCompact keeps acceptance criteria):** The Claude and Codex PreCompact hooks now take their text from one shared builder, `.doflow/shared/hooks/policies/compact-text.sh`. The text opens with the preserve list, which now also names "acceptance criteria and pending verification of the active task", so the 490-character cut can only shorten the git lines after it; recent commits come last and are joined by " | " (before, `paste -sd ' | '` joined them with a single space). Gemini's PreCompress line is unchanged. That Claude passes PreCompact stdout to the summary model is observed in Claude Code 2.1.304 and 2.1.308 (a read-only scan of both installed binaries; FU-w563w2, comment-only), not documented by the vendor; a live compaction check stays open. Not done: re-sending the active task pointer after compaction (FU-a5arwf).
- **Feature 109 (Worker eligibility), default change:** With codex probed (a probe stays valid 24 h), `dispatch --mode auto` (the default) and `worker --action select --edit` pick codex as a subagent worker, and each such run spends model calls; `--mode sequential` is the kill switch and applies when a dispatch starts. Codex worker eligibility rests on the free CLI checks in `core/worker-evidence/codex/2026-10-18-cli-check.json` and on one read-only and one edit live run (`core/worker-evidence/codex/2026-10-18-live-run-read-only.json` and `core/worker-evidence/codex/2026-10-18-live-run-edit.json`): both ran once on codex-cli 0.163.0, both reported success with an offered result, and the edit run was integrated as a commit by `DoFlow dispatch`. What is not established: that `.git` is read-only under workspace-write, spawn denial and permission-denial events were not exercised, and the evidence is not tied to the installed codex version.
- **Feature 085a:** The release workflow creates a draft GitHub Release, publishes prereleases
  under `beta-candidate`, verifies the registry install, promotes the dist-tag, then publishes
  the GitHub Release. Permissions are set per job; pins cover the external actions
  (actions/checkout, actions/setup-node) in release.yml; the reusable workflow call is a local
  path; `release-workflow` replaces the preflight `publish-dist-tag` check. See
  [Dist-tag policy](docs/reference.md#dist-tag-policy). The first tag cut after this change
  is the first to run the new pipeline. Trusted publishing remains design-only; publish and
  promotion use `NPM_TOKEN`.

### Removed
- **Gemini CLI harness (feature 127):** Gemini CLI was replaced upstream by Antigravity CLI, so the `gemini` harness, its adapter, hooks, probe and `--target gemini` are gone and DoFlow now projects into seven harnesses. The registry records `gemini` as retired with Antigravity as its replacement: `-t gemini` and `--target gemini` are refused with that pointer, and `workers.enabled`, `workers.models`, `workers.billing` and `primary.harness` report a retired id as an advisory and ignore it. An existing Gemini CLI install is released on the next `doflow install` or `doflow update` in that scope; files you edited are kept. At global scope Antigravity now writes its guidance-pointer section into `~/.gemini/GEMINI.md` and takes over the section a Gemini CLI install left there in one write; a file edited since is kept until `--force`. `install`, `update` and `reconcile` back up the files the release changes before applying it. `reconcile` is always forced, so it replaces an edited `GEMINI.md` DoFlow section (text outside the markers stays), and text a person wrote inside Gemini CLI's section is removed with it. The run's summary line reads `[RETIRED] gemini → antigravity: deleted N, stripped N, released N, dropped N, deferred N, kept N`. A full `rollback` restores every released Gemini CLI row and `targets.gemini`; `rollback -t <harness>` restores only the rows of the files it writes back. A lock that pins only `gemini` makes `reconcile` do nothing; run `doflow update` in that scope to release Gemini CLI's files.

### Fixed
- **Feature 084 re-review (also 083, 085, 103, 122):** adopted fixes from the six-row review and the 084 re-review: advice requests and endpoint DNS validation stop when the dispatcher budget ends, the bench bar and kind resolution fail closed, and package git commands strip inherited git location variables.
- **FU-5f7dwt (roadmap seed):** `proposed` is a known row key, so `seed --action check` no longer flags a store row that carries `proposed: true`. A draft row that sets `proposed` (true or false) is `seed-invalid`: only `seed apply` and `amend` write it, so a draft cannot pre-mark a row.
- **maint-p0 (roadmap seed amend):** `seed --action amend` on a live row that is `proposed` keeps it proposed; before, an unmarked draft replaced the row and promoted it when the call landed ready. Only `roadmap promote` clears the mark. The reference now says the terminal check is a speed bump, not proof of a person.
- **maint-patch2 (FU-3mr2gz):** the capability table now reports Copilot and Pi settings as unavailable, because DoFlow never wrote their settings files. Pi no longer declares a settings native target or path, the generated docs blocks are regenerated, and guard G5 now fails when a harness declares `settings: supported` but its adapter writes no settings file.
- **maint-patch (FU-aeyx13):** `doflow orchestrate --action start --dry-run` now exits 2 with a usage error. Before, the flag was silently ignored and a real start ran.
- **`doflow advise` broken in every packaged install (maint-advise-ext):** the advice registry check looked for the provider adapter at `<adapter>.ts`, but the package `build:package` stages ships every module as `.js`, so `doflow advise --action configure ...` on an installed package stopped with `advice registry is invalid: providers[0].adapter must name a file under src/runtime/advice/providers` and wrote nothing (the same check ran for `doctor`'s Decision Model section and every other advice verb). The adapter is a sibling module of the registry, so its file is now looked up with the registry module's own extension (`.ts` in a checkout, `.js` in the package); the safe-id pattern and the containment check under the adapter folder are unchanged. Two tests in `test/runtime/advice-registry.test.js` load the registry from a staged package and check a missing adapter, a `.ts` adapter in a `.js` tree and a path-traversing id are still refused. Swept the same class across `src/` and `bin/` (every `.ts` literal and `.ts` path built at run time, then every `src/`/`bin/`/`core/` path in a staged package checked for existence): this was the only runtime check; the adapter loader itself is a literal `require` map that `build:package` rewrites, and the other `.ts` literals are comments, target-repo analysis, or strings `build:package` rewrites together with the registry that holds their pair.
- **Load-dependent test flakes (FU-4jhpjj, FU-wdktxq):** Test-only; no production change. Waits and ceilings tuned to a quiet machine failed on a loaded one, and each now waits on the condition itself: the start wait in `test/runtime/slots.test.js` (5 s, now 60 s); the per-call, mirror and matrix timeouts in `test/e2e/telemetry-isolation.test.js` (5 s, 15 s, 119 s, now hang guards of 60 s, 120 s and 900 s; the end-of-matrix assertion `< 119000` is now `< 900000`); the IC-029 dispatch-controls test, whose fake worker slept 700 ms (the fake harness gains a `waitFor: <absolute path>` gate step); and the user-cancel tests in `worker-supervisor.test.js` (S-1) and `worker-secrets.test.js` (IC-030), which read the record the supervisor resolved instead of the settled one (both write orders now run, with no fixed delay). The IC-001 argv check in the dispatch-command test (FU-wdktxq) now removes the run id before the leak test, because a run id `p-e...` (1 in 16) contained the argv element `-e`; every leak shape is still caught.
- **Test fixtures in a live store under verify (FU-k9h1df):** `doflow verify`'s broad tier runs `npm test` with cwd in the calling checkout, and four tests in `test/runtime/context-pack-mandatory.test.js` called the context-pack handler without a state root, so their delivery records (`T.1`, `t-legacy`, `t-no-feat`, `test-spawn-count-task`) landed in that checkout's `.doflow/state/delivery` and then blocked record verbs with `store-conflict`. Each call now passes a temp state root; `test/runtime/verify-broad-tier-store-isolation.test.js` runs that file with verify's shell and cwd, from a linked worktree of a scratch repository with a scratch HOME and XDG_CONFIG_HOME, and fails when a file is added, removed or changed (compared by content hash) in the worktree's store, the main checkout's store, HOME or XDG_CONFIG_HOME; one writer control per root, plus overwrites of an existing store record and of `doflow/prune`, prove each shape is caught. It models cwd- and HOME/XDG-relative writes, not the caller's full environment. Test-only; verify itself is unchanged.
- **Compaction after a handoff from a linked worktree (FU-kda1bk):** `orchestrate --action handoff` looked for the feature folder to compact only in the calling checkout, so a linked worktree without `agent-docs` reported `skipped` and the main checkout's register and History were never folded. It now falls back to the main checkout's folder, through the same helper the policy gate decision uses, so the two cannot drift.
- **Verification reuse eviction (FU-kerery):** When the key read before a check faulted (null), the check's FAIL evicted nothing and an older stored PASS stayed reusable. The post-run tree read now also returns its key, and a FAIL (including a timeout or spawn error) evicts by it when the pre-run key is null. Reuse still ships off.
- **PreCompact text cut (FU-tsq77m, FU-zg76ce):** The shared PreCompact text (`compact-text.sh`, Claude and Codex) is capped at 490 bytes in every locale and no longer ends inside a multi-byte UTF-8 character. Before, under `LC_ALL=C` the cut could leave a lone lead byte that Codex's `jq --arg` rewrote to U+FFFD (so the decoded Codex message was longer than the Claude text), and under a UTF-8 locale the cap counted characters, not bytes. The preserve line still comes first.
- **Raw NUL bytes in a guard (FU-qk7n97):** `test/guards/reachability.test.js` held two raw NUL bytes inside template literals, which made grep treat the file as binary; they are now the `\0` escape. G23 (`hidden-unicode.test.js`) gains a scan that fails on a raw NUL byte in any tracked text file, `test/` included.
- **Feature 117 Phase C (stale task-state lock; FU-8acds5, FU-vgkrvd):** The per-file lock every task-state store writes through (`src/runtime/task-state.ts`: the task-attempt ledger, evidence, claims, readiness, retrieval, research requests, orchestration runs, delivery records, dispatch and worker stores, the decision register, the lifecycle event store and its upkeep) could be held by two processes at once: a lock older than 10 s was removed by name by whoever saw it first, and every release removed it by name, so two waiters that judged the same stale lock could both take it, and a holder paused past 10 s (a suspended machine, a debugger, SIGSTOP, a forward clock jump) kept writing after another process had taken over. A holder now marks the lock directory with its own `owner-<pid>-<random>` entry and holds the lock only while that entry is the only one in it; release removes only that entry and then the directory, if it is still the directory it held; a stale lock is reclaimed in place (the reclaimer enters it, checks it is the directory it judged, removes the judged entries by name), so no runtime moves a lock, and a reclaim adds its own entry before it removes any; a fresh acquire whose lock and entry are made more than 5 s apart removes its entry and starts over; and `updateTaskState` checks that its entry is still there after writing its temp file and before its rename, writing nothing when it is not (`lock-lost`; the temp file is removed; the task-attempt ledger re-runs the decision on the fresh store up to twice and then reports `lock-lost`, and context-pack records `delivery.reason: lock-lost`). The on-disk path is unchanged and the only new thing in it is `owner-*` entries; runtimes from before this fix wait on a fresh lock and fail closed on a stale one (`Could not lock`, `store-locked`) instead of taking it, cannot clear a crashed new holder's lock (their message says "retry shortly"; run any current DoFlow verb on that store, or remove `<file>.lock` when no DoFlow process runs), and their release of a lock reclaimed from them leaves the new holder's lock in place. Whatever a process leaves when it dies is reclaimed 10 s after the lock last changed, as before; a file inside a lock (no DoFlow runtime makes one) still blocks it until removed by hand, and `acquireLock`'s error now names it. Bounds, not covered (listed with the protocol in `docs/architecture.md`, "The task-state lock"): a holder whose lock has not changed for 10 s or more (a pause anywhere after its entry was made, or a forward clock step) that is then preempted between its ownership check and its rename long enough for a reclaimer to remove its entry and read (`--replay` of `LOST_ACK` in `test/helper/ledger-scenarios.js`); a holder that runs past 10 s where nothing checks it (an older runtime, storage pruning's record lock, and the stores that hold the lock around writes of their own: the decision register, the lifecycle event store and its upkeep, research-request runs, state-root moves); an older runtime's lock met by a by-name `rmdir` of an empty lock: two older runtimes breaking one stale lock at the same moment, which can also remove a new lock in its first two calls, and a new release paused past 10 s whose lock is replaced by an older runtime's between the release's identity check and its `rmdir`; an inode reused within one reclaim or one re-entry on a filesystem without birth times; the clock stepped back during an acquire, or file times coarser than 5 s; and, for liveness only, a lock left empty in rare cases waits out the 10 s. Locks with their own code are unchanged: storage pruning's record lock and upkeep's pass lock (the slot queue now uses this lock; see the FU-31dyvs entry). Evidence: the three regressions in `test/state/ledger-lock-race.test.js` are required and, for R-two-process and R-claim, are chooser rules rather than replay strings (each ends in an oracle violation on `e003dc0d`); `test/state/task-state-lock.test.js` pauses a process at every step of an acquire and of a reclaim while new and older runtimes act, and every check the protocol relies on (being alone, the publication bound, the reclaim's identity and listing re-checks, the re-entry's identity check and fresh name, the release's identity check, the pre-write check) turns at least one test red when removed; the sampler (seed 117) reports no violation and no incomplete schedule for S1 and S2 from a stale lock and S1 from none; and the SIGSTOP reproduction kept with the 117 feature records (`realpause.js`) gives PASS in all four runs where develop `e003dc0d` gives resurrected, lost-ack and two double-grants. macOS only; Linux and win32 were not run.
- **Slot lock (FU-31dyvs):** The lock of the machine-wide slot queue (`src/runtime/slots.ts`) was its own copy with the defect the task-state lock had before 117 Phase C: two processes that judged one stale or dead-owner lock both renamed it aside by name, so the second could move the first one's new lock and both held; the owner token was written after the `mkdir`, so a holder paused between the two could write its token into a lock another process had taken meanwhile; and its release had no `held()`, so a slot write whose lock had been reclaimed went ahead. The slot lock is now the task-state lock (`acquireLock` gains optional settings, the defaults unchanged): the same path and protocol, an `owner-<pid>-<start>-<random>` entry that names its owner, and a stale rule that keeps feature 115's, amended by the user: an entry whose owner is alive is never reclaimed, one whose owner is dead (or whose pid now has another start time) is reclaimable at once but, like every reclaimed lock, held only after a 10 s quiet hold (115 said "at once"), an unknown one, an empty lock or a directory of another name after 10 s; a process queued behind a holder that dies reclaims it without waiting out its budget; a file in the lock keeps it locked and the `Could not lock` error (after 30 s, or up to about 40 s when a quiet hold started just before then) names it. A slot change whose lock was reclaimed before its write or before deleting an emptied slot file changes nothing (`lock-lost`) and runs again on the fresh file, up to three runs. A lock left by an older runtime (`owner.json`) is judged by its token: a live owner's is waited on; a dead owner's token is removed in place only while it and the lock are still the ones judged. **Mixed installs:** older runtimes move a lock they judge stale aside by name whenever their move lands, so after any reclaim a current process keeps its entry in the lock for 10 s, holding nothing and keeping the lock young, before it uses it (every reclaim, because a current process that dies in its own quiet hold leaves a young lock with a dead entry that its successor must not use at once either); each reclaim costs those 10 s. Accepted cost (user decision): an older runtime still moves a current holder's lock aside once it is 10 s old and takes it; the current holder then writes nothing and runs again, each such move leaves a `<file>.lock.stale-*` directory that nothing removes, and an older runtime waits out the 10 s on a current lock whose owner died; also accepted (review C-3): an older runtime that stalls 10 s or more between creating the lock and writing its `owner.json` can end with two writers, and the first of the two writes is lost although both report success (two older runtimes have the same hole; it is gone once every runtime is current). Bounds (in `docs/architecture.md`, "The slot lock"): a pid reused within the same second as its first start counts as alive; an older runtime paused 10 s or more between judging a lock and moving it can still leave two writers; between a reclaim's token check and its unlink (one system call) an older runtime's new token can be removed, which leads to a second writer if that older holder runs 20 s or more, or 10 s or more when another older runtime is waiting; when two older runtimes judged one stale lock and the first released before a current process made a fresh lock, the second one's move can land on that lock with no pause at all (the older runtimes' own defect; the current holder writes nothing unless the move lands between its pre-write check and its rename); liveness needs one PID namespace; a stopped live holder blocks the lock until it resumes, as before. Evidence: `test/runtime/slot-lock.test.js` (competing reclaimers from three stale states, the publication window, a write and a delete after reclaim, the dead-token unlink race, an older runtime's move within 10 s of a reclaim for a dead token and for an old lock, a stray file, a dead holder ahead of a queued process, a SIGSTOP run with real processes, older-runtime locks dead and alive, pid reuse, and old/new real-process pairs against a frozen copy of the 115 lock in `test/helper/legacy-slot-lock.js`); the defect tests fail against `694ec9ba`, and the review's tests against the first version of this fix. macOS only. Nothing is released.
- **Slot lock starvation (release-beta7):** a `slot run` holder could stop with `Could not lock '<slot>.json' after 30s` before it registered its child or released the slot. Liveness probes (a `ps` each, slow on a loaded host) ran inside the slot lock, so every critical section cost one `ps` per queue entry, and every waiter took the lock on every poll even while a live holder held the slot, so the lock was rarely free and the holder could lose the unordered race for it for the whole budget. Liveness is now probed before the lock, from an unlocked read of the slot file (the death of a process is permanent; an entry not probed counts as alive until the next look); `slot release` leaves in place a holder that appeared after its probe; and a waiter whose grant cannot change (a live holder, or a live waiter ahead, and no dead entry) does not take the lock on that poll. Grants stay in arrival order and are decided under the lock only.
- **Feature 107-B readiness (separate from the guidance change above; FU-h6671a):** The readiness gate no longer lists a superseded evidence item as unresolvable, so superseding the item clears it. A claim of status `supported` now counts toward a requirement (the bug template's `root_cause`) only while at least one of its supporting items is live (active, fresh and bound); a claim whose only support was superseded no longer keeps the gate READY, and linking a valid replacement to the claim restores it.
- **Feature 112 — worker git exemptions:** Only exact worker sessions in canonical dispatch worktrees can exempt the bare reset shape containing `--hard` and the clean shape `(-[dfqxX]+|--force|--quiet)+` with exactly one `f` total. The hook also rejects `GIT_CONFIG_PARAMETERS`, `GIT_CONFIG_COUNT`, and `GIT_CONFIG_KEY_*`, and verifies the git directory and top level with `git rev-parse` under a clean environment. Only the git, rm, and find rules use the new command-position and wrapper handling; chmod, dd, and curl-to-shell keep their previous anchors.
- **Feature 112 — SQL text:** The SQL exception is a positive allow-list on the raw command: commit messages, selected echo/printf or cat literal/heredoc forms, and `gh pr|issue create|comment|edit` bodies. Only the forms listed in [Enterprise governance](docs/enterprise-governance.md#worker-exemptions-and-guard-scoping) qualify; every other command keeps its prior SQL verdict. Text written to a file that something else later executes is outside this guard.
- **Feature 112 — project database drops and Codex scope:** `guard.workerDropDatabases` is project-only; names match `[a-z][a-z0-9_]{0,62}` (at most 63 characters each), with at most 32 names and 1 KiB total. The launcher snapshots the list as `DOFLOW_GUARD_DROP_DATABASES`; IC-012 records up to seven launch variable names, with the seventh optional. Codex CLI 0.163 probes using `codex sandbox -P :workspace` denied `git reset --hard` in a dispatch worktree, `git clean` and writes in the main checkout, and writes to `<project>/.doflow/settings.json` when the project was outside sandbox-writable roots (not under `/tmp` or `$TMPDIR`, and not the command cwd); those operations succeeded with the project under `/tmp` or `$TMPDIR`. The production launch flag `-s workspace-write` was not probed separately. Codex `exec_command`'s per-command working directory is invisible to the hook, so exempt `git clean -f...` can act in any repository under a sandbox-writable root; the exemption remains for Codex because without it the feature has no effect for Codex workers. FU-gxbryp tracks the scope-specific possibility of planting a database name for a later launch.
- **Feature 111:** With `DOFLOW_CONFIG_DIR` unset, worker sessions' hook lines and the ledger lines
  of verbs they run, verify logs, and upkeep records now reach the project store. Before, hook lines
  were dropped until the first worker verb created `state/runs` in the worktree, after which hook
  lines landed there; verb ledger lines, verify logs, and upkeep records also landed there. Read-only
  workers on claim worktrees outside the project still have no route to the project store (follow-up).
- **Feature 110 (Trace join scope):** Worker runs join through their slug; hook lines and dispatch verify records join by explicit `worker_run` and `dispatch_run` ids when writers emit them, or by a labelled inferred activity window (`attrs.join: "activity"`) otherwise. In the kept live codex stores, the eight hook lines and two verify lines joined only by that inferred tier; no id join has been exercised by a real worker session, and worker-session verify is unreached. A line in an overlapping window with no single fitting activity stays ambiguous. Hook lines carry `role` and `worker_run`; the launch env carries `DOFLOW_WORKER_RUN`.
- Installed-runtime registry validation and real error reporting (FU-tz5h0m): `loadRegistry` and `validateRegistry` support a `sources` mode (`require` or `skip`). An installed runtime (holding only `bin/`, `src/` and `core/registry/`) defaults to `skip` mode via `registrySourceMode`, allowing registry-backed verbs to run outside a full source tree without requiring unprojected shared assets or native-projection sources. When a projected runtime fails registry validation, the dispatcher exits 2 (`stale-runtime`), reporting the runtime registry path and the first validation error verbatim (also for `worker` and `dispatch` under `--json`, whose own `registry-invalid` body is replaced) instead of asserting that the runtime appears out of date.
- Guidance truth and consistency (107-A): fixed shipped guidance, skills, and agent specs that contradicted each other or the code. `FLAGS.md` now names which skills own each flag. `DOFLOW_CHAIN.md` is the one place that states what the implement gate denies, and the constitution base, `do-plan`, `do-flow`, and its task-class reference point to it. The install-root search order, the Layout rows for shared policies, templates, and references, and the repo-layout rule now match the code and registry. Parallel work is conditional on disjoint write sets everywhere, including `MODE_Orchestration.md`. File-count and task-count thresholds agree, estimates use a range and its assumptions without confidence bands, and enforcement words name the policy script behind them. `CONSTITUTION_BASE.md` is v1.0.1 (PATCH). New guards G46 (`guidance-truth.test.js`) and G47 (`guidance-consistency.test.js`) check these statements against the scripts and registries that own the facts, and G4 (`flags.test.js`) and G24 (`instruction-lint.test.js`) are extended, including the stricter `default-vs-disjoint-parallelism` pair.
- **Feature 087a (Docs 2.0 facts):** Published docs site: the Mermaid diagrams (13 fences across five pages) now render instead of shipping as plain code, `/llms.txt` is served as an index of every page, and the quickstart and setup pages state the current install path and the Node range `^22.18.0 || >=24.22.1` (they no longer offer a clone-into-`~/.claude` install that the repository layout cannot satisfy). Architecture-page references to `.js` modules under `src/` now name the `.ts` files that exist. `requirements.txt` pins `pymdown-extensions` for the diagram fence, so the documented `pip install -r requirements.txt` and `mkdocs build --strict` work as written and the docs workflow installs from that one file. The pinned Mermaid build is loaded only on pages that hold a diagram, with a `sha384` Subresource Integrity hash. A new guard, `test/guards/docs-site.test.js`, fails when a nav page is missing from `llms.txt`, when any Node range in the quickstart or setup differs from `package.json`, when a page claims a Node 18 or 20 floor, or when a page holds a `mermaid` fence that `mkdocs.yml` and the pinned loader do not render.
- **git-state base tag (FU-c2amkb, FU-3wb6xx):** `do-git-state.sh --next-version` printed `base_tag` as the string `"null"` in a repository with no release tag (the argument was `${base_tag:-null}` and the jq test was for an empty string), where `--lifecycle` already printed JSON `null`; it now prints `null`. `find_base_tag` filtered only `v*`, so under the version sort a tag named `vx` outranked `v1.2.0` and proposed `next_version` `x.0.1`; it now filters with the same `vX.Y.Z[-pre]` pattern `--lifecycle` uses for `release_tags` (one `RELEASE_TAG_PATTERN`). `lifecycle-release.test.js` G1 asserted that `vnext` was the base tag (the bug, recorded as expected); it now expects `v1.0.0`. New `test/e2e/git-state-next-version.e2e.test.js`.
- **Detached upkeep leaves the hook's session (FU-0rgk31):** `storage_upkeep_async` in `hooks/policies/lib.sh` started the background `storage --action upkeep` with `nohup` only, so a harness that signals the hook's process group when the hook exits could take the upkeep down with it. It now runs it under `setsid` when `setsid` is on `PATH` (macOS has none, where it runs as before). Tests in `test/hooks/storage-upkeep-hook.test.js` use a stub `setsid` (present) and the plain path (absent, skipped where a real `setsid` exists). The group-kill effect was checked only with a simulated harness (a Linux container with util-linux `setsid`, bash 5.2: the upkeep survived the group kill with the change and was killed without it), not with a real harness; the test in `storage-upkeep-hook.test.js` checks that `setsid` is used, not the kill.
- **Retention count line singular (FU-rs5177):** the stderr line a retention pass prints read `retention: removed 1 event files older than N h` for one file; it now reads `1 event file` (other counts are unchanged). The two docs that described the unpluralised line are updated, and `removedLine` is exported so `test/runtime/lifecycle-retention.test.js` can pin both forms.
- **Crashed retention temp files are swept (FU-8g2g9z):** a verb that died between creating `.retention-<pid>-<chars>.tmp` (the retention journal) or `.migrated-<pid>-<chars>.tmp` (the migration marker) and renaming it left the file in `.doflow/state/lifecycle/` for good, because the storage sweep only matches `<name>.json.<pid>.tmp` inside record stores. Under the store lock, both the lifecycle verbs' upkeep and the storage engine's `lifecycle-events` pass now remove such a file once it is older than `staleTmpHours` (24; the engine passes the registry value, the verbs use `STALE_TMP_MS`, which a test pins to it). Younger files and every other name are left alone, and the removal is not counted in the `removed N event files` line. The sweep runs in any pass that takes the store lock (a migration or marker pass, or a retention pass), so a stale file waits until some pass does; in a bounded storage pass it checks the pass's stop before each unlink and counts each unlink against `maxFiles`, and a pass that stops there reports itself partial and leaves retention to the next one.
- **Backup temp owner start time (FU-kj372j):** `createFileBackup` wrote the temp directory's `.owner.json` `startedAt` from the caller-supplied backup date, and the stale-temp check ages a live owner's temp from that field, so a run given an old date had its live temp swept by another run's cleanup (the copy then failed with `ENOENT`). `startedAt` is now the time the run started. The backup's own id and manifest timestamp still follow the date passed in.
- **Backup id `.` and manifest entries without a mode (FU-fst0yq):** `assertSafeBackupId` accepted `.`, which `rollback` resolved to the backup root itself; it is now refused like `..`. A format-2 manifest entry whose `mode` is missing, not an integer or above `0o7777` made `chmodSync` throw inside the restore write (reported as the failure `ERR_INVALID_ARG_TYPE`, and the file had already been put in the pre-rollback snapshot); `planRestore` now refuses it with the reason `invalid mode`, after the existing path and content checks. `rollback` treats refused and failed files the same way (an error line each, exit 1), so only the reason and the snapshot change.
- **A resumed cancel no longer holds a task-attempts ledger open (FU-syq560):** the storage sweep's IC-028 check kept a `task-attempts` ledger open for any attempt in the `cancelled` state, including a cancel a later `resume` had cleared, so a feature that was ever cancelled was never pruned. It now uses the resume report's own `clearedCancels` (a cancel named in a resume's `cleared` list, or followed by a later resume) and leaves only uncleared cancels, active attempts and runs whose control is not `running` as open work. `task-run` is loaded only when a cancelled attempt is present. Cancelled attempts are paired with their resume by the attempt itself (`clearedCancels` also returns the attempt), so a malformed ledger with repeated or missing tokens can no longer make an uncleared cancel look cleared. `clearedCancels` also skips a null attempt entry instead of throwing, which would have failed the whole `task-attempts` pass for one malformed ledger.
- **Writer vs. empty-namespace sweep (FU-10t7cn):** the storage sweep removes an empty namespace folder with a plain `rmdir`, and `updateTaskState` made that folder and then took its `<file>.lock` (made without `recursive`) in a second step, so a sweep between the two made the writer fail with `ENOENT`. The folder and the lock are now taken together, and the folder is made again when the lock reports `ENOENT`, up to five times before the error is thrown. A held lock keeps its folder from the sweep, so nothing changes once the lock is taken.
- **Leading-zero retention window says why it is invalid (FU-k5g213):** `DOFLOW_RETENTION_HOURS=024` (or `007`) is rejected on purpose, since `024` reads as octal in many tools, but the warning only said "not a positive whole number of hours". The retention warning and the settings fault now add `(no leading zeros)` for such a value; the rejection itself is unchanged.
- **Retention keeps units that a newer DoFlow's events name (FU-dzzn17):** the fold ignores an event of a type it does not know (written by a newer DoFlow), so retention could delete a settled follow-up or goal that such an event refers to and leave that event behind as an orphan. `selectExpired` now keeps a unit when any string value or object key, at any depth, in the data of an unknown-type event (types taken from the fold's own `EVENT_TYPES`, no second list) equals one of its item ids. Matching is exact, so it keeps more than it needs rather than less. The selection is made exactly as before (a settled, expired unit that the fold can drop without changing anything else) and the protected units are removed from it afterwards, so the files deleted are always a subset of what the previous version deleted on the same events.
- **Backup pruning keeps concurrent backups and removes atomically (FU-j55357):** `applyRetention` kept the run's own backup plus the newest N and removed everything else, so `--prune 1` could delete a backup another run finished after this one's (and the other run then reported a restore point that was gone). A backup newer than the newest protected one is no longer a removal candidate (the run only reaps history older than its own backup). Each removal first renames the folder to `.tmp-del-<id>-<host tag>-<pid>-<hex>` and then deletes it, so a crash never leaves a half-deleted backup in the listing; a failed delete puts the folder back under its id and reports it as before. A `.tmp-del-*` left by a crash is deleted by the next pass at once, but only when its host tag (a hash of the hostname and, on Linux, the pid-namespace id from `/proc/self/ns/pid`; the hostname alone elsewhere) is this process's and its pid is no longer alive here: a live pass may still roll its folder back, so neither the prune nor the 24 hour `.tmp-` sweep ever deletes one by age, and another host's aside (a shared backup root) or a name without an owner is kept. A sweep under a different hostname, or in a different pid namespace, therefore keeps it. Two hosts that share a hostname and both sit in the initial pid namespace (or any platform that exposes no namespace id) get the same tag and are not told apart. If both the delete and the roll-back of a pass failed and it then exited, the next prune removes that backup, which that prune had already selected for removal. An aside is never listed or counted as a backup. "Newer" follows the backup sort order (the manifest timestamp, else the time in the id), so a backup dated in the future (clock skew, a hand-made id) sorts ahead of the run's own and is never pruned while its date is in the future. Apart from that one double-failure leftover, nothing is removed that was kept before. `backup-retention.test.js` test 1 now protects the newest backup, which is what a real run protects.
- **Space-separated flag values in the `do-*.sh` helpers (FU-r4ff7s, bash-args):** `do-paths.sh`, `do-git-state.sh`, `do-exec-paths.sh`, `do-review-package.sh`, `do-task-brief.sh` and `do-parallel-check.sh` read only `--flag=value`; `--flag value` fell through the argument loop with the flag dropped, so `do-paths.sh --json --slug 002-other` resolved the active feature instead of `002-other` (and `do-exec-paths.sh --task A.1` answered `missing-mode`) with no signal. A new sourced helper, `do-args.sh`, folds `--flag value` into `--flag=value` for the value flags each script declares (`--slug`, `--task`, `--group`, `--tasks`, `--base`, `--head`, `--harness`, `--phase`, `--class`), so both forms now give the same answer. The `=` form is unchanged, and a flag with no value after it (last, or followed by a word that starts with a dash) is still dropped as before. If `do-args.sh` is not beside a script, the script reads its arguments as before. `render-audit.sh`, `render-puml.sh` and `render-diagrams.sh` keep refusing the space form with exit 2. Test: `test/runtime/bash-args.test.js`.
- **Readiness locator root in a linked worktree (FU-tgrfdv, maint-runtime-b):** the readiness gate resolved a relative evidence locator against the record-store root only, so evidence for a file that exists only in the linked worktree the verb runs in was reported as an unresolvable locator (`file-missing`) and held the task at `NEEDS_EVIDENCE`. `ReadinessEngine` now takes `sourceRoot` (default: the project root), `evaluateTaskReadiness` passes it, and a relative locator resolves the way `evidence --action add` and the freshness check resolve it. With one root, behaviour is unchanged.
- **Readiness actions for stated inputs (FU-afkns5, maint-runtime-b):** an unmet `scope_clear` or `scope_verified` requirement now recommends passing `--scope "<boundary>"`, and an unmet `invariants_captured` requirement `--invariants "<invariants>"`; both fell to the generic `Gather evidence for requirement ...` action, which names no flag that can satisfy them. The requirements, the verdict and the flags are unchanged.
- **Namespaced runs were invisible to retention, `doctor` and `trace spans` (FU-c2ddw2):** Since 115 a run of a task id other than its feature's slug lives in `orchestration/<slug>/<taskId>.json`, but `listRunNames` in `src/runtime/storage/work-status.ts`, the `[MCP Consultations]` view in `src/runtime/health.ts` and the orchestration read in `src/runtime/trace/spans.ts` listed only the flat `orchestration/*.json`. A record whose run was RUNNING or AWAITING_GATE in a namespace was therefore judged `no-run` (and so finishable by age), `doflow doctor` counted none of those runs' consultations, and `doflow trace spans` dropped them (the trace never closed on their completion). All three now also read each `orchestration/<slug>/` directory (a `*.lock` directory is not a namespace); work status judges a record exactly as before namespaces existed (by the flat run copy alone, the same prefix rules and the record's own feature), and a namespaced copy can only keep a record: a RUNNING or AWAITING_GATE copy in the record's own namespace (for a flat record, the namespace its own `featureSlug`/`slug` names) keeps it open, an unreadable such copy (a link, a FIFO or a device there is read as unreadable and never blocks retention) keeps it `undecidable`, and a finished copy never makes a record finishable (a record under feature A is never judged by feature B's run of the same task id, and an own-namespace copy never overrides the flat run, its feature or its idle time); a flat record that names no feature and that more than one namespace holds a run for is `undecidable` and kept. A flat file whose namespaced copy exists (the seed `recordIn` leaves behind) is counted once. The doctor and trace output formats are unchanged; trace locators of namespaced runs read `orchestration/<slug>/<taskId>.json#...`.
- **Adopted-store declaration unguarded (FU-tbd9by):** `src/runtime/state-root.ts` takes the stores a linked worktree's records are adopted from out of `core/registry/storage.json` (the project-state stores that list it in `writers`), and only `test/runtime/state-root.test.js` pinned the seven current ones, so a store given `taskRecord`/`recordIn` without that declaration would never have its worktree records swept into the main checkout, and a declaration would outlive its last user. New guard G65 (`test/guards/adopted-stores.test.js`) cross-checks both ways: every store a helper call addresses through `taskRecord`, `taskStoreDir`, `recordIn` or `resolveTaskScope` is adopted, and every adopted store is addressed by one. Each call is tied to its own argument (a literal `store:`, or a `recordIn` `base:` resolved through a `'.doflow', 'state', '<store>'` path or `runStoreDir`/`RUN_STORE_REL`), so an unrelated `store:` literal in the same file is not attributed to it, and a call whose store cannot be resolved is reported instead of skipped. Its controls run on synthetic registries and sources and on the shipped sources with an adopter removed or added. Test and docs only; the guard inventory in `docs/architecture.md` lists it.
- **History compaction overwrote a concurrent artifact edit (FU-1jbmm3, history-compactor):** `doflow decision --action compact` read an artifact, wrote its archive chunk and then renamed a rewrite built from the text it had read, holding only the register lock, so an edit made to the artifact in between was lost. The rewrite now compares the artifact with the text it was built from after the temp file is written and just before the rename, and refuses with `<artifact> changed while it was being compacted` (reported in `failed`, the artifact keeps the editor's version, no temp file is left); the moved block is already in the archive and the next run does not copy it twice. This narrows the race to the gap between that read and the rename; it does not close it, which would take a lock on the artifact that its editors also take. `decision-register.ts` needed no change (its lock covers the register and views, not the artifacts).
- **Unknown-flag message and `--reason=x` (FU-8eqytg, cli):** the parser echoed an unrecognised argument whole, so a 300-character argument printed in full and an ESC byte reached the terminal raw. The message is now print-safe (`printSafe`: control characters become U+FFFD, a line break a space) and the echoed part is cut at 80 characters with `...`; the text of the error and exit code 1 are unchanged. `--reason=<text>` was refused as an unknown flag on every verb while `--reason <text>` was accepted (and ignored by `status`); the inline spelling now means the same as the spaced one (an empty `--reason=` is refused with exit 2, like the other inline flags). No verb gains or loses a flag.
- **Body masking misses command-shaped secrets (FU-ht8b3r, mask):** the body profile left `curl -u user:pw`, `mysql -psecret` and `password hunter2` as written, and kept another user's `/Users/<name>/` prefix, so a report body or excerpt could carry them. Rules 14 to 17 now mask the value of every `curl -u`/`--user` (also glued, `-uuser:pw`) and every password glued to `mysql`/`mysqldump`/`mysqladmin` `-p` within one command, a value that holds a non-letter after a bare `password`/`passwd` (plain prose such as "the password is required" is kept), and turn `/Users/<name>` into `/Users/<masked>` (`/Users/Shared`, `/Users/runner` and the running user's own home, already `~`, are untouched). They are body-only. Rules 14 and 15 are one left-to-right pass that tracks the current command: an unquoted value ends at a space, `|`, `;` or `&`, so the command text after it is kept, and a flag of another command (`sort -u`, `git push -u`, `mysql -P 3306`) is left as written. A command word (`curl`, `mysql*`, bare or as a path) is the command only at command position: the start of the text, a line or a segment after a break (`|`, `;`, `&`, a parenthesis, a backtick), the start of a quoted span, or after a wrapper word at the start of the segment (`sudo`, `env`, `exec`, `ssh`, `docker`, `sh`, `bash`, ...), after a prompt mark (`$`) or a variable assignment; a tool name inside a URL, a path or an argument (`curl https://h/mysql/x -u a:b`, `curl password mysql-8 -u a:b`) is not one, and a segment has one command. Quoted text is scanned, not skipped (`bash -c "curl -u a:b x"`, `ssh db1 'mysql -pS3cret'`), and a break inside quotes ends only the command inside them. The result is stable under a second application. The scan is linear, so a long line of repeated `curl `/`mysql ` words or quotes stays fast. A leading `Running:`-style label, prompt mark or variable assignment does not use up the command position. Known gaps: a command word after any other word (`please curl -u a:b`) is not seen, a command word that a wrapper only prints (`sudo echo curl documentation -u unique`) is, a plain-letter value after a bare `password `, a password of one to three digits (`reset password 2 times` is prose), `/home/<name>` and `C:\Users\<name>` homes, and other tools' secret flags (`sshpass -p`, `redis-cli -a`). The reports-home half of the followup was already done by `config-home.ts`.
- **`followup --action take` on an item shown done said "is taken" (FU-vc0agq, follow-up store):** a taken item whose feature finished is listed as `done` (derived on read), but `take` on it was refused with `<id> is taken; only an open item can be taken`. It now refuses with the same reason `settle` gives (`<id> is done because feature <slug> finished (derived from git and the release records, not recorded on the item); only an open item can be taken. Nothing was written.`). The refusal and its exit code are unchanged.
- **`failure --action settle` hung on a FIFO (FU-vc0agq, failure store):** `appendSettlement` opened `settlements.jsonl` with a plain append, so a FIFO at that path blocked the open for ever and a symlink there was followed. It now appends through the capture writer's regular-file check (`O_NONBLOCK`/`O_NOFOLLOW`, then `fstat`): a FIFO, link, device or unwritable file makes `settle` exit 1 at once with `<path> is not a regular file that can be appended to ... Nothing was written.`, and `--as imported` creates no follow-up.
- **Task-attempt ledger revision advanced by two per write (FU-08tzhg):** `mutate` in `src/runtime/task-attempts.ts` raised `revision` on the object read from disk, and `updateTaskState` then stamped that value plus one, so a store went 13, 15, 17 while each claim, finish or release result reported the value in between. A write now advances the stored `revision` by exactly one and the result reports the stored value; a refused or stale call still writes nothing. Existing ledgers keep their revision and continue from it. `revision` stays strictly increasing; the only readers of the ledger's revision are the `status` and `inspect` output.
- **Cancel cleared by wall clock (FU-82p04v):** `clearedCancels` in `src/runtime/task-run.ts` treated a cancelled attempt as cleared when any `resume` history entry of its run was stamped later than `cancel.at`, so a cancel written after a resume by a host whose clock was behind read as cleared and the task could be claimed again. A `resume` entry that carries a `cleared` list is now authoritative: it clears only the attempts it lists, whatever its stamp (every resume writes the list). Only a run none of whose `resume` entries carries a `cleared` list (a record written before the list existed) still clears by a resume being stamped later than the cancel. IC-005 row 4 (feature 080 design) is amended to say so.
- **File removed in the execution worktree read as unchanged (FU-ev7r3g):** `measureSources` in `src/runtime/task-sources.ts` tried the execution worktree and then the plan roots, so a declared file deleted in the worktree but still present in the main checkout was measured from the main copy and `resume` reported it unchanged. When the attempt's execution worktree exists it is now the only place an entry is read: a file absent there is `absent`, and `resume` reports it `removed`. The plan roots are used only when no execution worktree is recorded or it no longer exists (that task is `unverifiable` as before). IC-013 (feature 080 design) is amended to say so. A declared file that is untracked or ignored and so exists only in the main checkout now reads `absent` at claim and at resume instead of being measured there.
- **Worktree create and remove pruned unrelated worktree records (FU-mysatc):** `WorktreeManager.create`, `remove` and `removeVerified` ran `git worktree prune` on the user's repository, which also forgot every other worktree of the user whose directory was merely missing (an unmounted drive, a directory deleted by hand). They now drop only the administrative record of the worktree path they manage, and only when its directory is gone and the record is not locked; every other record survives.
- **Run store path named once (FU-mtjqt9 C-14):** No behaviour change. `src/runtime/implementation-gate.ts` exports `RUN_STORE_REL` and `runStoreDir(root)`, and the orchestrator's default state folder, its `list` action and its CLI handler take the run store path from there instead of each joining `.doflow/state/orchestration`. The store walker in `src/runtime/state-root.ts` (`storeFiles`) is still a separate walker from `runFilesAt`; merging them needs an edit to `state-root.ts` and is left open under FU-mtjqt9.
- **Lifecycle reads under `DOFLOW_UPKEEP=off` never make the store lock (FU-mtjqt9 C-10):** `readFold` fell back to one read under `events.lock` when the retention journal's generation moved on every one of three reads, which made the lock folder although the switch promises no upkeep writes. With `DOFLOW_UPKEEP=off` (exactly) it now throws `StoreLockedError`, which the lifecycle and failure commands already report as a `store-locked` refusal, and nothing is written. With the switch unset the fallback is unchanged.
- **A corrupt state file no longer echoes its bytes (FU-mtjqt9 C-13):** `readTaskState` put the `JSON.parse` message into its `store-unreadable` error, and that message quotes the first bytes of the file, so `orchestrate --action status` on a corrupt run journal printed a fragment of it. The error now names the file and `SyntaxError` only; the code, the exit status and the recovery advice are unchanged.
- **`orchestrate` read of a run file follows no link and cannot block (FU-16c2wz):** every action that reads a run (`status`, `annotate`, `complete-stage`, ...) read the run file with a plain `readFileSync`, so a FIFO at `orchestration/<id>.json` made `orchestrate --action status` hang until it was killed, and a run file or namespace folder that linked outside the store was read from the target. The read now uses the list action's policy: no link on the way to the file or at it, a regular file of at most 1 MiB, opened `O_NOFOLLOW|O_NONBLOCK`. A file that fails it makes the command exit 1 with `Run file '<path>' is not a regular file inside the run store ... Nothing was read.`; an ordinary run file reads as before. The same read now covers every probe that runs before it: the check that decides whether a flat run file is this feature's (a FIFO there no longer hangs `status --slug <feature>`), `verify`'s readiness check (a linked run file or namespace folder is refused, not followed), and the lookup of a run in another checkout (a linked run file or namespace folder is not matched).
- **`orchestrate --action status` finds a namespaced run without `--slug` (FU-wrnnaq):** a run started under `--slug aaa` lives at `orchestration/aaa/<id>.json`, and `status --task-id <id>` run from a branch that names no feature, or another one, answered "No workflow run" for a run `--action list` shows as running. With no `--slug`, `status` now falls back to the one run of that id under any feature namespace, in this checkout first and then the other checkouts, and exits 1 naming the candidate files when more than one feature holds the id (`--slug` then picks one). Only `status` falls back; every action that changes a run still needs the feature to resolve. A flat run file that names no feature and sits in another checkout is still not opened by `status`. The text form of `status` prints a `Feature: <slug>` line under the header, naming the feature whose run it opened.
- **Bash 3.2 regex negative control no longer fails on Bash 4+ (test-only, `test/settings/capture-agreement.test.js`):** the test "negative control: a bash block whose regex uses `\s` fails the corpus on bash 3.2" only fails on Bash 3.2 regex semantics, so it failed on every Ubuntu job of the beta.6 `test` run. It now reads the Bash major (`DOFLOW_TEST_BASH`, default `/bin/bash`) and skips on Bash 4 and later with a version-specific reason; the positive corpus guard stays active on every POSIX host.
- **HOME-less bash spawns in tests start clean (FU-85a127, test-only):** the beta.6 macOS test legs printed `Error: $HOME must be set to run brew.` from HOME-less `bash` spawns and broke the "writes nothing to stderr" asserts in `test/hooks/no-home-hooks.test.js`, `test/settings/config-home-parity.test.js` and `test/hooks/emission-faults.test.js`. `test/helper/home-less-bash.js` now starts bash with `--noprofile --norc`, drops `BASH_ENV` and `ENV`, and, with `HOME` absent, takes the Homebrew folders off `PATH` unless a hook tool (`jq`, `shasum`, `git`, ...) would vanish with them; the three tests use it with every assert unchanged, and `test/helper/home-less-bash.test.js` simulates two brew vectors. The failure does not reproduce on a local Mac and a fake-bash start-up simulation stands in for the runner, so the runner trigger is unproven: that this fixes the beta.6 macOS Release leg is expected, pending CI, and is proven only by the next tag run.

### Documentation
- **Orchestrator context modes spec (issue #9):** `docs/specs/orchestrator-context-modes.md` now gives the final status of the four stages: stage 2 is superseded by feature 075 item-level delivery, stage 3 is replaced by the run ledger and `trace spans` (with the missing pack-to-stage link recorded as a followup), and stages 1 and 4 are retired with reasons. Closes #9.

## [2.0.0-beta.6] - 2026-10-18

### Added
- `doflow config list [--json] [--show-origin] [-g]` displays the effective settings and their origins.
- Layered settings add user `settings.json`, project `.doflow/settings.json` and `.doflow/settings.local.json`, plus registry `core/registry/settings.json`.
- Feature 105 adds `doflow-run model-role --exclude-family` to filter declared model families and label candidates
  `cross-family`, `overlaps-author` or `unverified`; usage errors list known families and JSON reports dropped ids as `familyExcluded`. Registry `families` remains a stopgap.
- Feature 088 adds telemetry contract v1 in `core/registry/telemetry.json`; `DOFLOW_TELEMETRY=off` disables telemetry writes. The shared bridge
  writes hook lines; verification writes `verify.*` lines, and trace ids are carried on run records.
- `doflow-run trace spans` projects spans from the run ledger, telemetry and 080 records; paired-perf options
  were added under `bench/perf`, and guard G45 checks the contract. Phases E–H remain deferred; G-O1 worker-run parts were unreached.

### Changed
- **This release's config home follows one rule everywhere.** `XDG_CONFIG_HOME` when it is an absolute path, else `$HOME/.config` when `HOME` is an absolute path, else there is no config home. A relative or empty value is ignored and the account's home folder is never consulted. In 2.0 Node read the account's home when `HOME` was unset and the shell scripts aborted with `HOME: unbound variable`; with `HOME` unset or relative there is now no config home in Node and in shell alike.
- A relative `XDG_CONFIG_HOME` is ignored and `$HOME/.config` decides. In 2.0 the shell scripts and some Node code read the relative path against the working directory; users who had one will find their session state under `$HOME/.config/doflow/session-env` from now on, and the old folder is no longer read.
- With no config home the hooks no longer exit: `lib.sh` in the shared policies and in each harness continues, session hooks (`session-start`, `user-prompt-submit`, `stop-check`) skip their state work and exit 0, and a guard hook such as Kiro's `pre-bash-guard` reaches its own decision.
- `doflow advise --action configure` exits 2 with a usage message, and writes nothing, when there is no config home.
- Failure capture reads `failure.capture` from `<config home>/settings.json`. The dispatcher, the shell policies, the JS hook runner and Node apply one text rule: any value other than `"on"` means off, and a settings file that is unreadable or not a regular file means off. See [Config home](docs/reference.md#config-home).
- In this release, a linked worktree with no settings files in its own `.doflow/` reads project settings from the main checkout, including legacy `decision-model.json` and `prune` files. A worktree with its own settings continues to use them.
- `advise --action configure` and `failure --action capture --set on|off` write `settings.json`; legacy `decision-model.json` and `failures/off` remain untouched.
- Settings written by this release are not read by earlier betas or 2.0.x, which keep reading `decision-model.json` and `failures/off`.
- `doflow config list` redacts URL query values and user information in displayed settings, including opaque and malformed endpoint forms.
- A linked worktree writer targets the inherited main-checkout settings layer and reports that location without silently changing inheritance.
- Stop-check with no state allows the turn instead of repeating a prior block.
- `failure --action capture --set off` preserves malformed settings in a mode-0600 backup before replacing them; `--set on` resolves DoFlow-owned lexical duplicates, preserves an existing `failures/off` sentinel and reports `effective: off`.

### Fixed
- Settings JSON parse errors report the byte offset only; the file contents are not included in errors.

### Deprecated
- `decision-model.json`, the one-line `prune` files and the `failures/off` sentinel were still read through 2.5.0, the last version that read them; later versions ignore them (see Unreleased, Removed). Until 2.5.0, `doflow config list` identified each legacy source with a deprecation note and the corresponding `settings.json` key.

## [2.0.0-beta.4] - 2026-10-13

Prerelease of 2.0.0 on the npm `beta` dist-tag (`npx @khoavu882/doflow@beta`). It replaces 2.0.0-beta.3, which is deprecated because it could not run when installed from npm.

### Fixed
- The npm package now runs when installed from npm. It ships JavaScript built at pack time from the TypeScript sources with Node's built-in type stripper and adds no dependency. Version 2.0.0-beta.3 is deprecated because it shipped `.ts` files under `node_modules`, which Node refuses to run.

### Changed
- The published package's runtime files are `.js` again; source checkouts keep `.ts`.

## [2.0.0-beta.3] - 2026-10-13

Prerelease of 2.0.0 on the npm `beta` dist-tag (`npx @khoavu882/doflow@beta`); `latest` stays 1.24.1. 2.0.0 stable follows once the
context-budget and evidence-attempt work (P1) lands.

### Added
- Benchmark baseline and contracts for the retrieval roadmap (P0): a retrieval benchmark under
  `bench/retrieval`, latency budgets under `bench/perf`, a tool inventory under `bench/inventory`,
  and a guard (G33) that keeps them consistent. `bench/` is not part of the npm package, so
  installs are unchanged.

### Changed
- **Breaking: the Node.js floor is raised from `>=18` to `^22.18.0 || >=24.3.0`** (`engines.node`). DoFlow's own
  runtime (`src/`) is now TypeScript, run directly by Node's native type-stripping, with no build
  step and still no runtime dependencies. Every module under `src/` is reachable from
  `bin/doflow.js` (156 of 156), so no part of the CLI can run on an older Node. Node 18 and 20 are
  no longer supported. The floor is where type-stripping is on by default and silent: Node 22.18.0 and
  24.3.0. Node 22.6 to 22.17 and 23.0 to 23.5 only strip types behind `--experimental-strip-types`,
  which DoFlow does not pass, so they are below the floor. Node 23.6 to 24.2 strip types by default
  but print `ExperimentalWarning: Type Stripping is an experimental feature` to stderr on every `.ts`
  load, so the floor skips them (Node 23 is end-of-life).
  - On a Node that cannot strip types (below the floor, or stripping turned off with
    `--no-experimental-strip-types`, for example through `NODE_OPTIONS`), `doflow` now exits 2 with
    one line naming the running Node, the required range and that flag, instead of a SyntaxError.
  - Check with `node -v`. On Node 18, 20 or an older 22.x/23.x, install Node 22.18 or later (or
    24.3 or later) before running `npx @khoavu882/doflow` or `doflow update`.
  - To stay on the last release for Node 18/20, pin `@khoavu882/doflow@1.24.1`.
  - `docs/setup.md` states the floor and the reason.
- **Breaking (installed output shape): runtime files under `.doflow/runtime` that were `.js` are
  now `.ts`** (for example `git.js` -> `git.ts`). `bin/doflow.js` stays `.js` and the `doflow` and
  `doflow-run` entry points do not move. A script of your own that requires an installed runtime
  file by its old `.js` path breaks; `doflow update` removes the old file (see Fixed).
- All of `src/` is TypeScript: 156 `.ts` modules, 0 `.js` under `src/`. CLI behaviour is unchanged.
  A guard (G30) fails if a plain `.js` is added under `src/`.
- Node's module compile cache is enabled at the CLI entry (`bin/doflow.js`), so the cost of
  transforming each `.ts` module is paid once per Node version and file content. It honours
  `NODE_COMPILE_CACHE` (cache directory) and `NODE_DISABLE_COMPILE_CACHE` (turns it off), and with
  neither set lives in Node's default location. If the API is missing or throws, the CLI still runs,
  without the cache.
  - Measured at 073's tip (452e881) on the development machine, interleaved runs under the same load, `--version` / `--help`:
    1.24.x source (837f8bf) 64 ms / 66 ms; this release with the cache 57 ms / 61 ms (25-30 runs);
    this release with the cache off 109 ms / 112 ms. The cache is what keeps the CLI at or below
    1.24.x; without it start-up is slower.

### Fixed
- `npm test` runs on the supported Node versions: the script discovers `test/**/*.test.js` with Node's own glob, because Node 22.18 and 24 do not recurse a directory argument. 2.0.0-beta.1 and 2.0.0-beta.2 were tagged but never published (their release gates failed: test discovery on the Node floor, and a test that needed PlantUML on the runner).
- Failures you settled on 1.24.x reappear once after upgrading. A failure's fingerprint includes the
  module path of its frame, which now ends `.ts` instead of `.js`, so each distinct failure shows up
  as a new, unsettled entry. List them with `doflow-run failure --action list` and settle each again
  with `doflow-run failure --action settle --fp <fp> --as noise|fixed|imported --reason "<why>"`.
- `doflow update` prunes runtime files a newer version no longer ships. A file under the shared
  runtime trees (`runtime.cli`, `runtime.lib`, `runtime.registry`) that the new version no longer
  produces is removed when its bytes still match what DoFlow recorded, including after a partial
  update that left out a harness still holding a record on it (a bare `update` targets Claude only).
  Previously such files, for example the `.js` copies left by the `.js` -> `.ts` renames, stayed.
  Verified on a scratch v1.24.1 Claude install updated through each of the 8 harnesses: 89 orphans,
  0 afterwards.
  - A file you edited, a file DoFlow has no record of, and a file whose real path leaves the
    tree (a symlink) are kept, and `update` names each one.
  - `doflow update --dry-run` lists every file it would prune or keep and deletes nothing.
- `doflow update` reports what it retained, after the run and under `--dry-run`, as `doflow remove`
  already did: files left in place because a harness outside the run still claims them.
- On a case-insensitive filesystem (macOS default), a rename that changes only letter case no
  longer deletes the file the same run just wrote, and `verify` now reports a file the run wrote
  that is missing. Reproduced three times on APFS before the fix.
- `doflow rollback` restores the ownership ledger (`.doflow/state/ledger.json`) together with the
  files, so `update` and `remove` work after a rollback. Before, they refused the restored files as
  "modified outside DoFlow" (reproduced: update, rollback, update exited 1 with 48 refusals; remove
  exited 1). Backups taken by `install` and `update`, and the snapshot taken before a rollback,
  now include the ledger.
  - Restored: the ledger only. Not restored: runs, evidence, recovery records, the lock and the
    install manifest.
  - A rollback narrowed with `--target` leaves the ledger as it is, because restoring it would
    rewind the other harnesses' records.
- `doflow update -t codex` no longer refuses an update whose only work is a runtime prune or the
  release of a stale ledger row.

### Known limitations
- After a rollback, files the rolled-back update created stay unowned until the next `update`
  adopts them.
- On a v1.24.1 Claude install, `install -t codex|gemini|kiro|antigravity` can refuse because
  `hooks.shared: policies/lib.sh` is reported modified. Seen at HEAD and at 8bf9644; not fixed here.
- A bare `doflow update` still targets Claude only; pruning follows the runtime files DoFlow
  recorded for every harness, but the update itself does not.

## [1.24.1] - 2026-10-11

### Fixed
- Unified Antigravity CLI (`agy`) and Antigravity IDE global and workspace skill discovery and runtime reachability:
  - Added user-scoped skills directory under `~/.gemini/config/skills` matching Antigravity's official customization specification.
  - Projected DoFlow skills and shared runtime (`~/.doflow/`) to global scope with full runtime reach (`doflow doctor` verified).
  - Allowed `managedInstruction()` to safely append DoFlow marker sections to existing project `AGENTS.md` files without throwing conflicts.

## [1.24.0] - 2026-10-11

### Added
- Decision model advisory routing via `doflow advise`: local loopback-only second opinions for `verify-risk`, `task-class`, `tier`, `followup-triage`, and `review-depth`, bounded by DNS resolution budgets and symlink write prevention.
- Context footprint budgeting with `compileBoundedContextPack`, partitioning mandatory and optional context slices under explicit byte ceilings with omission tracing.
- Ambient TypeScript declarations in `types/runtime.d.ts` included in the package distribution, alongside strict performance latency budgets.
- Hybrid RAG retrieval using Reciprocal Rank Fusion (RRF) for bounded lexical and semantic result merging.
- Storage retention, on by default. Every store DoFlow writes has one bound, declared in `core/registry/storage.json` and listed in `docs/reference.md`: the 40 newest verification logs within 30 days; per-task records 30 days after their work finished; run partitions after 180 days; the 3 newest recovery snapshots plus the one the ledger names; settled lifecycle events after 180 days; orphan report bodies after 24 hours; session folders after 30 days and project folders after 90 days. Open, waiting and unfinished work is never removed.
- Cleanup runs silently after runtime verbs (at most daily per root), after `verify`, after `install` and `update`, and from session hooks. Each pass stops after 750 ms or 5,000 removals, so the first passes after upgrading remove an existing backlog over several runs.
- `.doflow/state/.gitignore`, written once when the state folder exists, keeps runtime state out of `git add -A` except `ledger.json`. `doflow remove` deletes it with the other control files.
- `doflow storage [--action report|prune|upkeep] [--json] [-g]`: report every store and what a pass would remove, or prune now.
- The `prune` setting: `.doflow/prune` for a project and `~/.config/doflow/prune` for the user, `on` or `off`.
- `doflow orchestrate --action handoff --mcp-outcome <server>=<outcome>`, repeatable: records what a stage did with each MCP server it names, as `used`, `nothing-usable`, `skipped:<reason>` or `unavailable`. The outcome is stored on the run's history entry, and the `--json` snapshot gains `consultations` and `mcpWarnings`. A named server with no outcome prints a warning after the handoff; nothing here changes an exit status or blocks a stage. Any other action refuses the flag with exit 2.
- `doflow doctor` gains `[MCP Servers]` (per installed harness and scope, whether each server a shipped stage names is selected, configured, not selected, not taken or unknown, with the command that adds it) and `[MCP Consultations]` (per stage, the outcomes over the last 20 recorded runs and the runs with none), and `mcp.servers` and `mcp.consultations` in `--json`. Neither section enters `[Warnings]` or `[Findings]` or changes the exit status. Because finished orchestration journals are pruned 30 days after their work finished, the 20-run window counts only the runs still kept.
- `doflow-run brief-tools` and a tier, tools and report-format block in every generated dispatch brief (`task-brief` gains `--harness` and writes a `*-brief.json` record beside the brief). The block names the model tier for the task's owner, the tool that answers each kind of search on this machine (as the harness's MCP tool name where it has that server, else the command), and the MCP servers the current stage expects, and asks the report to end with a `Tools used:` line that the next handoff reads. If the verb fails, the brief says so in that place and is otherwise unchanged.
- Guards G28 (`test/guards/mcp-claims.test.js`: every MCP server a skill or guidance file names is in the registry, a skill step and the registry's `steps` agree, `docs/setup.md` carries each trigger verbatim, and no text claims an optional server is always used) and G29 (`test/guards/brief-tools-registry.test.js`: the brief block follows the registries and names no provider or server in code).

### Changed
- Settled follow-up and goal events are pruned after 180 days by default. `DOFLOW_RETENTION_HOURS` still sets the window when present, and still applies while the `prune` setting is `off`.
- `trace`, `stats` and `discover` without `--days` cover at most the last 180 days, since older run partitions are pruned.
- The MCP steps of `do-brainstorm`, `do-design` and the research reference of `do-document` now state use as conditional on a concrete trigger (a named library's behaviour stated as fact; a decision with more than one interacting part or competing option) and ask for one recorded outcome per server, replacing wording that read as if the servers were consulted on every run. The always-loaded `MCP_Context7.md` and `MCP_Sequential.md` guidance now carries only that registry trigger sentence in place of their keyword and example lists (1,745 and 2,012 bytes down to 902 and 830). The servers remain optional and opt-in. `docs/setup.md` lists each server's trigger and the outcome labels.

## [1.23.0] - 2026-10-09

### Added

- A standalone-prompt nudge on Claude Code and Codex. On the first prompt of a session that reads as a clear imperative code-change request (a change verb that names a code thing or a file path) and names no `/do-*` skill, the existing per-prompt hook adds one advisory note suggesting `/do`; the model still does the task, and a session is nudged at most once. It makes no model call, stores no prompt text and never blocks a prompt. The other six harnesses have no hook for this and get only the rewritten skill descriptions below.
- The nudge is switched off with a one-line `prompt-nudge` setting file holding `off`: `<repo root>/.doflow/prompt-nudge` for a project, `${XDG_CONFIG_HOME:-$HOME/.config}/doflow/prompt-nudge` for a user. `on` or no file leaves it running; when both files exist the project file decides alone, and a file that is unreadable, empty or holds any other word counts as `off`.
- The nudge rules are data, not code: the `promptNudge` object in `core/registry/workflows.json` (message, verbs, nouns, lead-ins, blockers, path pattern), read by `core/harnesses/shared/hooks/policies/prompt-nudge.jq`. Guard G25 (`test/guards/prompt-nudge-registry.test.js`) checks the object's shape.
- A labelled prompt corpus (`test/hooks/prompt-nudge.corpus.json`) and its runner (`test/hooks/prompt-nudge.test.js`) in the normal test suite. A prompt labelled silent that nudges fails the test; recall on the prompts labelled as requests is printed as a diagnostic line and never asserted.
- The `description` of `do`, `do-implement` and `do-flow` now steers a plain change request that names no `/do-*` skill to `/do` first. This is the only steer on harnesses without a prompt hook (Gemini CLI, Antigravity, OpenCode, Pi, Copilot CLI, Kiro).

- The shipped quality rules (always loaded) now also say to state uncertainty plainly, never invent sources, figures, citations or quotes, warn when a claim may be outdated, and never attribute a statement to a real person without verification. This adds 389 bytes to the always-loaded guidance of every session on every harness (9,603 to 9,992 bytes of the 10,245-byte G13 ceiling).

### Changed

- Claude Code now receives the first-prompt context. The hook emitted the Git block, up to 4,000 characters of the previous compact summary and the prior-session warning in a form Claude Code ignores, so none of them reached the model. It now uses the nested `hookSpecificOutput` form Claude honours (Codex already did). A live run confirmed that Claude receives the Git context and the nudge. The first prompt of every session start therefore carries that context, which costs tokens once per session start (including after compact, clear or resume). The hook now emits the `branch — sha` session title in the form Claude Code documents; the hook's own rule is to leave a title the session already has. That the title is applied was not checked. The nudge's decision cost no longer grows with the length of the prompt, and the hook stays near its existing 100 ms budget on an idle machine.
- The `do-implement` bench case now expects a plain change request to resolve to `do`, matching the rewritten descriptions.
- Runs started before DoFlow 1.22.0 recorded readiness no longer get a grace: their implementation handoff (and `complete-stage`) is refused until a READY readiness record exists for the task, with the refusal naming the `readiness` command to run; `verify` reports `INCONCLUSIVE`, and the pre-implementation hook holds their source edits to the same readiness rule as any other run. New runs no longer write the `readinessFloor` key; run files that carry it stay valid and need no migration.

### Fixed

- `update` no longer refuses guidance files whose bytes another harness's install recorded. A Pi, OpenCode, Copilot or Kiro install made by v1.14.x next to a Claude install was refused as "modified outside DoFlow" because only the four runtime assets accepted a sibling's recorded bytes; the guidance tree (`guidance.context-layer`, `kiro.guidance-tree`) now does too, which supersedes the runtime-only limit of 1.15.0 (hand-edited files are still refused). The replacement notice now reads "replaced shared files written by ..." instead of "shared runtime files".

## [1.22.1] - 2026-10-09

### Fixed

- The wait for a state-file lock is now bounded by elapsed time as well as by attempts, so a slow host no longer outlasts a live holder's 10 s staleness window and takes its lock; this showed up as the decision-register and readiness-record lock tests failing on macOS CI.
- The Cross-OS Tests workflow now runs the Node test matrix on pull requests and pushes. Its `os_matrix` input exists only for `workflow_call`, so the matrix job was never created outside release tags and macOS was only tested at release time.

## [1.22.0] - 2026-10-09

### Added

- `verify --scope <path>[,<path>…]` bounds the change-scope tier for a task with no plan, and is added to a plan's bound when there is one without narrowing it. A trailing `/` is a directory; one path that is empty, absolute, `.`, contains whitespace or climbs out with `..` refuses the whole value. A `bound:` line under the tier names where the bound came from, and when nothing bounds the change the tier lists where `verify` looked and the command that bounds it.
- Every `readiness` call records its evaluation under `.doflow/state/readiness/`, whatever its state, and prints a `Recorded:` line (`record` and `declaredScope` in `--json`). A `--scope` that is a list of paths is also the task's declared scope for `verify`. A previous record that cannot be read is moved to `<record>.unreadable` and a `Replaced:` line says so; a record written by a newer DoFlow is never replaced, and the call exits 1 and says so.

### Changed

- `verify` finds the feature's plan from a linked worktree: `--plan-path`, else the feature folder in the current checkout, else the main checkout's. The `bound:` line names the plan it used and which checkout it came from.
- `orchestrate` `handoff` and `complete-stage` of a gated `implementation` stage refuse, before changing anything, unless a READY readiness record of the stage's template was made before the call; run the `readiness` command the refusal prints to clear it. `--verification-plan`, `--scope` and `--invariants` on those two actions no longer satisfy the check, and a note says they were not read. A run started in another checkout of the same repository is read and updated where it lives.
- A `verify` report that would pass is `INCONCLUSIVE` while the task's run has its gated stage pending and no READY readiness record exists.
- The pre-implementation hook also checks readiness and reads the main checkout's feature folder, records and runs from a linked worktree. It now refuses a source edit on Claude Code, Codex (after its hook review), Gemini CLI, Antigravity and Kiro in two cases: a feature branch with all three artifacts and a decision register but no READY record, and an open `bug`, `refactor` or `dependency-change` run with its implementation stage pending; both also apply from a linked worktree. OpenCode, Pi and Copilot CLI have no hook layer and are checked at the handoff and by `verify` only, and `trivial-edit` is held at the handoff and by `verify` only on every harness. Runs now store `featureSlug` and `readinessFloor`, and the frozen-behaviour guard now forbids the hook script from invoking the runtime rather than from naming `readiness`.
- A run started before this release gets a warning in place of the handoff refusal, and keeps its `verify` status, until 1.23.0, which ends that grace. The hook treats such a run as no run.

## [1.21.0] - 2026-10-08

### Changed

- `install`, `update`, `remove`, `reconcile` and `rollback` take a run lock, so one runs at a time per scope. A second run prints a waiting line, waits up to 60 seconds, then exits 1 and changes nothing. A lock is stale after 10 minutes or when its holder is gone; after Ctrl+C the next run clears it and prints one `Cleared a stale DoFlow run lock` line. `--dry-run` and the read-only commands never take it. It is not supported on network file systems or Windows.
- `install`, `update`, `remove` and `reconcile` without `-g` refuse a project root that is your home directory: one `[ERROR]` line pointing to the `-g` form, exit 1, nothing changed. A ledger that already mixes project rows into the global scope keeps them, and no command removes them.

### Fixed

- Codex: an `[mcp_servers.X]` table you wrote in `config.toml` under the same name as a DoFlow server is left untouched and is not recorded as DoFlow's. `install` and `update` say so when they skip it.
- Codex: `config.toml` and the other files DoFlow rewrites keep their file mode.
- Codex: a ledger row that 1.18 to 1.20 recorded for a table of yours is released with `doflow update -g -t codex --mcp <your other DoFlow servers, or none>`; the `modified outside DoFlow` conflict now names that command. DoFlow then stops managing the table and keeps it.
- Codex: an empty `[features]` table, or root-level `features.x` keys, no longer gets a second `[features]` table, and the line DoFlow adds to an empty `[features]` table carries a DoFlow comment. A `features` value that cannot take a new key is refused with the file unchanged.
- `update` removes the installed copy of a source file DoFlow no longer ships, for Claude, Codex, Kiro, OpenCode and Pi, as Copilot and Gemini already did. A copy you edited is kept and reported.

## [1.20.0] - 2026-10-08

### Changed

- `install` and `update` back up only the files the run changes or owns, and record the files the run creates, in a per-file copy with a format-2 manifest, instead of archiving whole harness homes. An earlier DoFlow cannot restore these backups: DoFlow 1.19's `rollback` of one takes a whole-home snapshot, restores nothing, and still reports success, so keep that in mind before downgrading.
- A file that holds only MCP entries is never backed up, for `install` as well as `update`.
- After each `install` or `update`, DoFlow keeps the newest 3 backups of that scope; `--prune N` keeps N and `--prune 0` keeps all. An `update` with nothing to change prunes nothing, so the first run after upgrading that prunes is an `install`, or an `update` that changes files; it removes the older DoFlow-written backups beyond 3 and says how many it removed. `--dry-run` shows that count first. The legacy `.claude/backups` folder is never pruned.
- `rollback` restores what the backup holds, lists the files the run created and leaves them in place, and exits 1 when a file cannot be restored. With no `--target` it restores the whole backup. Backups made by 1.19 restore as before.
- The pre-rollback snapshot holds only the files the rollback overwrites.
- `list-backups` shows each backup's origin and size.
- `--dry-run` reports how many files and bytes a backup would hold and what retention would remove.

## [1.19.0] - 2026-10-07

### Changed

- The lifecycle store moved from `agent-docs/lifecycle/events/` to `.doflow/state/lifecycle/events/` at the repository root. It is local to the machine and not shared; DoFlow still never stages, commits or pushes it and adds no ignore rule. The first `followup`, `lifecycle`, `goal` or `failure --action settle --as imported` command copies an existing store once and leaves the old folder untouched; a marker, `.doflow/state/lifecycle/migrated.json`, records the copy so the old folder is never read again. Every lifecycle command prints a line saying the old folder can be deleted for as long as it exists. A failed copy exits 1 with `store-migration-failed`, changes nothing, and the next command retries.
- `--mcp` now applies to every targeted harness that takes MCP servers and is recorded per harness in `doflow.lock`; `update` reuses each harness's own selection. A non-interactive run with no `--mcp` takes, per harness, the selection recorded in `doflow.lock`, else the servers an installed harness already has, else none, so a Pi, Kiro, OpenCode, Copilot or Antigravity install no longer registers the whole catalog by default.
- `remove` now deletes the MCP entries DoFlow owns for Claude, Kiro, OpenCode, Copilot and Antigravity, and a narrower `--mcp` removes the deselected servers from them; entries you wrote or edited stay.
- Pi removes the MCP entries it owns when the selection is empty and no longer prints the selection notice.
- `install` and `update` print one `MCP selection:` line naming each harness's servers and where the selection came from.
- `update` no longer backs up a target whose only changes are MCP entries.
- `status` prints an `MCP selections:` line with each harness's recorded selection, and `status --json` reports them under `mcpSelections`.

### Added

- `DOFLOW_RETENTION_HOURS`: set to a positive whole number of hours, each lifecycle command removes the event files of settled follow-ups and goals whose newest event is older, never open, taken or unfinished ones, and prints one stderr count line. Unset keeps everything; an invalid value warns and removes nothing. Run state and the old `agent-docs/lifecycle/` folder are never cleaned.
- `doflow.lock` keeps the rows of harnesses a run did not target, and a harness leaves it only when its last owned resource is removed.
- `reconcile` warns about a harness installed in the ledger but missing from the lock, and `--json` lists it under `unpinned`.

### Fixed

- Claude, Kiro, OpenCode, Copilot and Antigravity MCP entries are owned per server through ledger rows, so a same-named entry you added is never overwritten, taken over or deleted. DoFlow takes over an unrowed entry only when a 1.18.0 install recorded writing it, and a run that changes no file still records the entries DoFlow owns and says so.

## [1.18.0] - 2026-10-06

### Added

- Pi MCP registration: DoFlow writes the selected MCP servers into Pi's own config, `~/.pi/agent/mcp.json` (global; `$PI_CODING_AGENT_DIR/mcp.json` when that variable is set) and `.pi/mcp.json` (project; Pi reads it only after the project is trusted). Entries are spliced into the file's own bytes, so your entries, formatting and file mode survive install, update and remove; a same-named entry is never overwritten; an entry you edit becomes yours; remove deletes only what DoFlow added, and a file only if DoFlow created it. A malformed file blocks install and update but not uninstall, and no file text appears in errors or recovery records. Pi's MCP capability is now `supported`.
- Kiro installs a copy of the shared guidance tree under `.doflow/guidance`, and `retrieve` finds its tree the way the dispatcher does: the nearest `.doflow` that has one, then `~/.doflow`.
- `status` reports a harness DoFlow never installed as `not-installed`.
- G23 flags every Unicode default-ignorable code point (variation selectors, soft hyphen, fillers and the rest) and keeps a leading byte-order mark; an emoji presentation selector after a pictograph is allowed.
- The committed bench baseline is captured on claude-sonnet-5-5 for all 46 cases with each case's side and token usage; `bench/config.json` pins that model and sets the per-run token ceiling to 250,000. `bench parity` reports a duplicate baseline key and the report prints `unknown` for a null cell.

### Changed

- `pre-bash-guard` also blocks `git push -f`, `+refspec` and `git -C x push --force` (`--force-with-lease` stays allowed), `find` deletes with no scoping predicate, `~user` and `/Volumes` deletes, here-string and ANSI-C-quoted shell, and `sudo -u`, `xargs -n` wrappers; matching stays case-insensitive.
- The implementation gate hook applies to `feat/`, `feature/` and unprefixed or other-class branches; fix, bugfix, refactor, chore, release and hotfix branches are no longer blocked.
- The `stop-check` prose filter is fence-aware, ignores URLs and headings but not a marker next to them, runs in linear time on long lines, and sends linter output to stderr.
- Removing Claude or Codex leaves nothing of DoFlow behind: an instructions file that held only DoFlow's section is deleted, the user's own bytes are handed back unchanged, Codex hook scripts that match the shipped bytes and an emptied `config.toml` table are removed, the Copilot adapter removes files an update drops, removal prunes `agents` and `skills` folders it emptied, and a Codex plan with broken DoFlow markers is refused before anything is written.
- `doctor` reach reads every ancestor ledger up to HOME and names each install root and what hides it.

### Fixed

- `verify-hooks.sh` runs hermetically under a fresh HOME and XDG_CONFIG_HOME; `user-prompt-submit` creates its session directory before writing; the compaction hook reads its branch through `run_with_timeout`.

### Known limits

- No Pi binary was run: the Pi version floor and trust behaviour come from Pi's public docs.
- A Pi-only install registers every catalog server, and `--mcp` narrows the selection only when claude or codex is also targeted; `PI_CODING_AGENT_DIR` moves only `mcp.json`.
- A project install rooted at HOME shares one ledger with the global install; Codex removal is scope-aware, but the lifecycle's move sweep is not.
- Five triggering bench cases assert behavior a routing-only run cannot produce, so they read lower than in the old baseline.

## [1.17.0] - 2026-10-06

### Added

- Bench corpus: 13 should-not-trigger cases (one per skill) graded by the new `skill_not_routed` assertion over `routing.json`, and a `split` field (train or held-out) on every case with `plan --split`.
- Bench usage record: a validated `timing.json` per run (`total_tokens`, `duration_ms`); a missing or malformed record reads as unknown, never 0.
- Bench token ceiling: `costCeiling` in `bench/config.json`; `plan` exits 2 on a known projection over it and warns when the projection is unknown; `report` warns only.
- Bench without-skill arm: `plan --arm without-skill` for behavioral cases, graded `withheld`, `leaked` or `unrecorded`, with an `armDelta` in `report`.

### Changed

- `bench parity` and `bench report` mark cases added since the committed baseline as pending, awaiting a paid baseline capture, instead of failing.

### Fixed

- `bench plan` output piped to another process was cut at 64 KiB because the runner exited before stdout drained.

### Known limits

- No paid bench run was made: the new cases and the without-skill arm have not been measured against a model, and the committed baseline is unchanged.
- `parity` compares a case's side only for cases whose baseline result recorded a `split`; the committed baseline has none.

## [1.16.0] - 2026-10-06

### Added

- G23 (`test/guards/hidden-unicode.test.js`) fails on Unicode tag characters, zero-width and bidirectional controls in shipped prose and code.
- G24 (`test/guards/instruction-lint.test.js`) checks that `doflow-run` verbs and anchored path references in guidance, skills, agent specs and pointers exist, and flags declared opposite-default pairs; exceptions are declared with a reason in `test/guards/instruction-lint.json`.
- G22 guards the total of all skill descriptions against Codex's 8,000-character fallback, and G13 prints the always-loaded size per file and per harness projection.

### Changed

- The Codex registry rows record all 12 hook events (`PermissionRequest`, `PostCompact` and `Interrupt` as `different`) and cite learn.chatgpt.com; the Copilot row records the global `~/.copilot/copilot-instructions.md`; the Kiro hook-trust note says untrusted workspaces still ask before shell commands. The format-drift baseline is refreshed.

### Fixed

- Gemini agents were installed where Gemini CLI does not read them and with a frontmatter key its schema rejects. They are now written flat to `.gemini/agents/<name>.md` (project) and `~/.gemini/agents/<name>.md` (global) with only the documented keys; Antigravity keeps its folder form. An update moves installed agents, and a hand-edited agent at the old path is kept with a notice naming it.

### Known limits

- Gemini CLI discovery of the new layout was verified against its documentation and the installed files, not by running the CLI.

## [1.15.0] - 2026-10-05

### Added

- The `doflow-run` verbs and the guidance tree reach Pi, OpenCode, GitHub Copilot CLI, Kiro and Antigravity after a standalone install, at project scope and, where the harness has skills, at global scope. Antigravity global installs no skills and no runtime and prints a notice saying so.
- `doflow doctor` reports static runtime reach per harness and scope: a `[Runtime Reach]` section, additive `harnesses[].reach[]` JSON, and exit 1 when an installed harness cannot reach the runtime. The doctor text line now reads `adapter PASS`.
- An offline smoke test (`test/e2e/runtime-reach.e2e.test.js`) installs all eight harnesses into scratch directories and runs the installed resolver, shim and read verbs under an emptied environment.

### Changed

- The "no runtime found" hint names the harness: `install -t <harness>`. The install help lists all eight targets and the real default (`claude`).
- A shared runtime file is accepted as known-good when a sibling harness's ledger row recorded its bytes; replacing it prints a notice. Only the four runtime assets qualify, and a hand-edited or foreign file is still refused.

### Fixed

- `stop-check.sh` never fired on Claude Code or Codex: it read a top-level role their transcripts do not write. It now reads the payload's `last_assistant_message` or the real transcript shape, honours `stop_hook_active`, blocks a given message once, and the Codex front door passes exit 2 through.
- The compact summary was re-injected into every new session with no expiry. It is now injected once, claimed atomically, cut to 4,000 characters, and can no longer fail a prompt.
- An Antigravity project install no longer needs the current directory to be the checkout.

### Known limits

- Installs of the five harnesses made before this release report no runtime reach until `doflow update -t <harness>`.

## [1.14.2] - 2026-10-05

### Changed

- `do-code-review` keeps its guardrails inside the compaction window. Its `SKILL.md` was 22,393 bytes, so `## Boundaries` started past the 5,000-token window that is re-injected after compaction and was dropped there. The maintainer-only sections (adding a language, regression fixtures) moved to its README and the directory tree was removed; the file is now 18,840 bytes with `## Boundaries` at byte 16,784. No review rule, threshold or step changed.
- `RULE_02_WORKFLOW.md` asks for a task list "when the session offers one" instead of naming `TodoWrite`, a Claude Code tool, for all eight harnesses.
- Documentation says eight harnesses where it meant eight, and `docs/architecture.md` states the five harnesses the guidance layer applies to (Claude Code, Codex, Gemini CLI, Kiro and Antigravity).

### Added

- Guard G22 (`test/guards/skill-caps.test.js`) enforces the skill size caps: a skill's `description` plus `when_to_use` at most 1,536 characters, each `SKILL.md` at most 20,000 bytes with `## Boundaries` starting by byte 19,000, and each workflow's skills at most 100,000 bytes in total (estimates at 4 bytes per token). Each assertion has a control that proves it can fail.

### Fixed

- The dispatch guard (G9) built its archetype pattern with a `.md` suffix that skills never write, so it matched nothing in any skill; it now matches the bare names and has a control.
- The loaded-context rails are unchanged and every class measures lower: `feature` 221,311 of 225,000 bytes, `review` 38,192 of 42,000, `dependency-change` 81,609 of 85,000.

## [1.14.1] - 2026-10-05

### Changed

- Skills and agents write clean context. `ARTIFACT_VOICE.md` gains a "Dead context" rule: a status section states only what is true now and is rewritten in place, a resolved blocker or finished phase leaves the page, a fact lives in one artifact that others cite, and an agent's report holds outcomes, evidence locators, deviations and open questions without restating the brief. The state template, the `state.md` step of `/do-execute-plan` and the five agent specs carry the same rule; the specs gain a one-line "Hand-back" section. The loaded-context rails are unchanged (the `feature` class measures 224,670 bytes against its 225,000 rail).

## [1.14.0] - 2026-10-05

### Added

- Four runtime verbs keep what a feature leaves behind: `followup`, `lifecycle`, `goal` and
  `failure`, reached through `doflow-run <verb>` (and `doflow <verb>`). They are available wherever
  the DoFlow runtime is installed, which is the Claude Code, Codex and Gemini CLI targets today.
- `/do maintain` in the `do` skill walks every open report, follow-up and (inside the DoFlow
  repository) captured failure, and settles each with the user's answer: keep, dismiss, promote,
  start a fix, or done with evidence. It adds no skill and no task class, and edits no source file.
- A project follow-up list. `followup --action add|list|take|settle|promote|report` records what a
  feature deferred, with its source (the feature and stage, a run, a release, a report or a manual
  entry), a state (`open`, `taken`, `done`, `dismissed`) and the date added. Discovery
  (`do-brainstorm`) shows the open follow-ups before it asks a question; `lifecycle --action init`
  tracks the new feature and takes the chosen items; a taken item shows `done` once its feature is
  finished. `promote` turns items into a new intent under `agent-docs/intent/` and never touches an
  existing one. The handoff step records each deferral in the same step with
  `followup --action add --stage <stage> --statement "<one line>"`, taking the feature from the
  branch; an installed runtime finds the helper that resolves it next to the runtime. On a branch
  whose feature has no folder, such as a bug or refactor run, the call writes nothing, exits 2 and
  asks for `--slug <feature>` or `--source run --task-class <class> --task-id <id>`.
- The lifecycle store. One write-once JSON file per change under `agent-docs/lifecycle/events/`
  at the repository root (the first real working tree, so linked worktrees share it). There is no
  marker file: every read folds the events in time order, so two clones holding the same files agree.
  Feature status (`in-progress`, `awaiting-release`, `finished`) is derived from git on every read
  and is never written. A read costs a fixed number of git processes, not a number per feature.
  Measured by the implementer at 25, 100 and 300 features: about 22 git processes for the overview
  and 30 for a preview behind the tip, independent of the number of features. Counted from Node
  alone, a call starts 6 git processes for the overview, 16 for a preview behind the tip and 8 for
  a preview at the tip, at any number of features. The overview prints the newest 10
  finished and awaiting-release features with a count of the rest; `--json` keeps every one.
- Release detection. `lifecycle --action release --tag vX.Y.Z` previews the tracked features a
  release ships and writes nothing; after the tag exists, `--confirm` records the release locally, which
  finishes those features and the follow-ups they took. `--feature` adds a feature git could not
  detect and `--exclude` removes one. `lifecycle --action status` shows one feature's derived status
  and `lifecycle --action merged` records a merge git cannot show. The release ritual previews it.
- Reports. `followup --action report` files a product problem as a follow-up. The full body stays on
  this machine, masked and capped at 1 MiB, under `${XDG_CONFIG_HOME:-$HOME/.config}/doflow/reports/`;
  the project store keeps only the id, a masked 2 KB excerpt and the size.
- Goals. `goal --action add|item|check|link|list|done` keeps one outcome and its checklist as
  DoFlow's own record, independent of any harness command of the same name. A feature may serve one
  goal and none has to. The agent proposes that a goal is done when every item is met; only a user
  channel (`question`, `gate`, `prompt`) closes it, and a goal with unmet items needs a reason.
- Machine-local failure capture. When a DoFlow command ends in an internal error (a programming
  error, a system error with a code, an escaped throw), the dispatcher crashes, or a guard hook
  fails open because its own install is broken, one masked line is appended to
  `${XDG_CONFIG_HOME:-$HOME/.config}/doflow/failures/events.jsonl`. `failure --action list` folds the lines
  into entries by fingerprint (new, regressed, noise, fixed, imported); `settle` records a verdict,
  and in the DoFlow repository `--as imported` makes a follow-up. Capture is on by default; turn it
  off with `failure --action capture --set off` (creates an `off` file) or
  `DOFLOW_FAILURE_CAPTURE=off` (the file wins over the variable). Nothing is sent anywhere.
- `do-git-state.sh --lifecycle` reports the integration ref, feature branch prefixes, release tags
  and base tag for the lifecycle verbs, so bash and Node resolve them one way.
- What you need to know:

  - DoFlow never stages, commits or pushes `agent-docs/lifecycle/` or `agent-docs/intent/`, and writes
    no `.gitignore`, `.gitattributes` or `.git/info/exclude` rule for them. What to do with the folder is
    the user's decision.
  - Failure capture and report bodies stay on the machine that produced them. No part of this feature
    makes a network call. The verbs run local `git`, and `bash` for DoFlow's own `do-git-state.sh` and
    `do-paths.sh` helpers.
  - Stored text is shown print-safe. A follow-up, goal or failure line can come from another clone or a
    hand edit, so control characters (terminal escapes included) and bidirectional marks in it are shown
    as U+FFFD and line breaks as a space, both in the JSON a verb returns and in each printed line; a
    report excerpt keeps its line breaks in JSON. Nothing stored is changed.
  - The verbs treat a repository's files as untrusted. An event file is read only when it is a regular
    file of at most 256 KiB, never through a symlink, FIFO or device, and anything else is listed as
    unreadable with the reason; a symlinked `agent-docs/lifecycle` or `events` folder is refused with
    exit 2. Writes to the store take a lock. `--batch` and `--file` read only regular files of at most
    16 MiB. A report body has terminal escape sequences removed and is cut to a bounded size before it
    is masked. A FIFO or other non-regular file where a failure file should be is skipped by every
    capture writer and listed by `failure --action list`, so it never hangs a command or a hook. The
    project label in a failure line written by the Node CLI or the hook runner never carries the home
    path, whichever way home is spelled.
  - Nothing in the loop blocks an edit, a write or a commit, and capture never changes a command's
    output or exit status.
  - The loop runs on the Claude Code, Codex and Gemini CLI targets, which carry the runtime. On the
    other five targets the skills read but `doflow-run` is not projected, so the lines do nothing there.
    Extending the runtime to them is recorded as a follow-up.
- Known limits:

  - A merge git cannot show is not detected as shipped: squash merges, rebase then fast-forward, plain
    fast-forwards and cherry-picks give no evidence. They appear under `notDetected` in the release
    preview and are added with `--feature <slug>` or confirmed with `lifecycle --action merged`.
  - Release detection and pre-release tags: an unrecorded pre-release tag such as `v1.0.0-rc.1` can take
    its features out of the final release, and recording a release after a later tag exists credits the
    features to that later tag. The rule is not settled.
  - Masking is best-effort, not a guarantee. A random 40-character key that starts with `/` can stay
    unmasked (about 0.6% of such keys), and forms such as `curl -u user:pw`, `mysql -psecret` and
    `password hunter2` can survive into a one-line statement or an excerpt. The machine-local report body
    is the protection for what a report carries.
  - The lifecycle events folder has no compaction step and grows with use. A feature folder that exists
    only in a linked worktree is not tracked. An orphan report body is left if the process dies between
    the body write and the event write.
  - Goal checklist ids (`C1`, `C2`, ...) are numbered on each clone, so two clones adding an item at
    once can pick the same id. The first in event order wins; the other is shown under the goal's
    conflicts, with its text and a line saying how to add it again.
  - The bash failure writers (the dispatcher and the hook helper) only append and never rotate. The
    failure file is rotated the next time a Node writer or `failure --action list` runs.
  - `failure --action settle` appends to `settlements.jsonl` with a plain append, so a FIFO placed at
    that path blocks the settle until something reads it. Capture and every listing are not affected.
  - The bash failure writers write `~` only for a working directory under `HOME` as spelled; with a
    symlinked `HOME` or `HOME` unset they store the path as it is.
  - What ran on the Codex target: a real install into a scratch home, with the lifecycle verbs run through the
    projected Codex dispatcher and the release, report, goal and failure verbs run through the installed
    runtime. The Codex CLI itself and any model were never invoked, and no Gemini target run was made.
    Untested: a model driving the verbs on any target, and a project whose `v*` tags mix pre-releases.

### Changed

- `/do-execute-plan` no longer runs the per-phase quality review by default; pass `--review` to run it
  (`--review=false` is gone). Documented in `docs/flags.md` and `docs/reference.md`.
- No older behaviour changes. A feature, workflow run or folder created before this release works
  as under 1.13.0, and its earlier follow-ups are not collected. An end-to-end test extracts the
  v1.13.0 runtime with `git archive`, runs the chain verbs against it and against this checkout's
  runtime, and requires the same bytes apart from time and generated ids; it skips, naming the
  tag, when the `v1.13.0` tag is not in the clone. It compares the checkout, not an installed copy.
- `git-state --next-version` now takes its base tag from one shared function, `find_base_tag`, which
  the lifecycle output also uses; the proposal it prints is unchanged.
- The loaded-context rails in `test/guards/context-budget.test.js` were raised for the new guidance
  lines: the `feature` class from 224,000 to 225,000 bytes (the overview and init lines in
  `do-brainstorm` and the follow-up line in the handoff step) and the `documentation` class from
  56,000 to 57,000 (the handoff line). The always-loaded guidance did not grow.
- `src/runtime/cli.js` and `src/runtime/cli-result.js` usage helpers take an optional error so a
  programming error caught on a usage path is captured; the usage output and exit status are unchanged.

## [1.13.1] - 2026-10-03

### Fixed

- The shared Bash safety policy (`pre-bash-guard`, used by the Claude, Codex, Gemini and Kiro
  targets) no longer blocks a recursive delete of a path under `/tmp`, `/private/tmp` or
  `/var/folders`. It blocks recursive `rm` only when a target is the filesystem root, the home
  directory (`~`, `$HOME`, `${HOME}`) or a system directory (`/Users`, `/etc`, `/usr`, `/var`,
  `/private` and similar), in any flag spelling (`-r -f`, `-fr`, `--recursive --force`).
- Text inside quotes or a comment that merely mentions a dangerous command, such as a commit
  message or an `echo`, no longer trips the guard; a command run through `bash -c`, `sh -c`,
  `eval`, `$(...)` or backticks, including inside double quotes, is still checked.
- The normal pattern mode and the built-in fallback now apply the same recursive-`rm` rule,
  including after `sudo`, `env`, `command`, `time`, `nohup`, `xargs`, a pipe or `&`.
- The guard's cost no longer grows with the size of the command: an 800-line heredoc takes about
  90 ms, not 13 s.

## [1.13.0] - 2026-10-03

### Changed

- Features with a decision register keep their task records (evidence, claims, research, outcome,
  retrieval plans and context packs) in a per-feature folder, `.doflow/state/<store>/<slug>/`, so
  two features that use the same task id no longer read each other's records. The task-store verbs
  accept `--slug`. Features without a register keep the flat layout. **A feature that already had a
  register under 1.12.0 no longer reads the flat records it wrote before this release.** Those files
  stay on disk untouched.
- For features with a register, `verify`'s change-scope tier is now bounded by the files the plan's
  tasks list plus the feature folder, measured from the merge base with the integration branch.
  A changed file outside that bound fails the tier, so `verify` exits 1; nothing is blocked from
  being written or committed. Paths under `.doflow/` never count. Features without a register keep
  an unresolved change-scope tier.
- `git-state --next-version` takes its base from the highest `v*` tag merged into HEAD or into the
  production branch (local or remote-tracking), so a release tagged on a `main` merge commit is
  found from `develop`. The result gains a `warning` key when `package.json` disagrees with that
  tag.

### Fixed

- Every verb that takes a feature slug, in the runtime and in the bash helpers (`paths`, `prereqs`,
  `validate`, `render-audit`, `task-brief`, `parallel-check` and the rest), refuses one that is not
  letters, digits, dot, underscore or dash (starting with a letter or digit, no `..`) with exit 2
  and `{"error":"invalid-slug",...}`, before reading or writing anything. A slug derived from the
  branch names the branch in the message. An explicit `--slug` that names no feature is noted on
  stderr.
- `decision --action compact` attempts every artifact and reports the ones it could not compact in
  `failed[]`, with status `partial`, instead of stopping at the first. An unclosed fence or comment
  after the History section no longer refuses compaction.
- `validate` no longer reports a decision id inside a URL, a link target, a query string or a file
  name as stale or unknown; ids joined by `/` in prose are still checked. With a register, headings
  and checklist lines inside fenced examples are ignored.
- `decisions.md` escapes backslashes in a statement, so each decision renders as one table row.
- Handoff guidance: the decision step drops reworded copies of live decisions, fixes an `unknown`
  finding from the live list, and runs in `do-implement` on every run and on `do-flow`'s
  clarification path.

## [1.12.0] - 2026-10-03

### Added

- Decision register for features: `doflow decision` (`init`, `add`, `list`, `compact`) records every
  decision made during a feature in `decisions/register.json`, with `decisions.md` showing only the
  current decision per topic and `decisions/archive.md` keeping superseded decisions and rationale.
- Stage handoffs compact the History sections of requirement, design, specs, data-model and plan
  into `decisions/history/`, leaving a pointer, so later stages load current text only.
- `validate` reports `stale` and `unknown` decision references in features with a register; the
  resolver reports `decisions`, `decisions_register` and `has_decisions`; the context pack carries
  the live decisions.
- Chain skills register each stage's decisions before handing off, and `do-brainstorm` creates the
  register for new features. Features created before this release get no register and validate
  exactly as before.

## [1.11.0] - 2026-10-02

### Added

- Shared agent archetypes inherit the host's available tools, letting the orchestrator enable web
  and documentation MCP research tools according to each task's evidence needs.

### Fixed

- Markdown review recognizes agent definitions that omit a fixed `tools:` allowlist.

## [1.10.0] - 2026-09-29

### Added

- Feature stages can record conditional, source-linked external research requests without adding a workflow stage. Blocking unanswered requests prevent stage completion; research results remain tied to the feature task.

## [1.9.0] - 2026-09-27

### Added

- `doflow inventory` reports DoFlow's managed assets across the global and project scopes at once:
  it joins the copies that describe one logical asset, judges each copy's currency against what the
  current source would produce, names which copy a harness will actually load when two scopes hold
  one, and flags unmanaged files that a wholesale-loaded directory makes operative. A copy the
  report cannot judge is reported as unjudged rather than assumed current, and any finding the
  caller must act on produces a non-zero exit.

### Fixed

- `doflow list-backups` and `doflow restore` find backups again that were written before lifecycle
  metadata moved under `.doflow/`. The read path now covers the pre-`.doflow` root as well, while
  writes stay canonical, so a rollback is no longer silently empty on an install that predates the
  move.
- The cross-OS test suite reads a file mode portably. The previous BSD/GNU `stat` fallback ran both
  commands and concatenated their output, which failed every run of the suite since v1.7.0 and,
  because the release workflow gates publishing on it, silently blocked v1.8.0 through v1.8.3 from
  ever publishing.
- The documented-path guard no longer requires the two deliberately git-ignored `bench/` output
  directories to exist. It failed on every clean checkout while passing in any working tree where
  the bench harness had run.

### Changed

- `do-execute-plan`'s steps 3 and 10 moved into reference files, and dead code was removed along
  with the guard gaps that had let it stay unreferenced.

## [1.8.3] - 2026-09-18

### Changed

- Lifecycle backups and install metadata now live under the scope-neutral `.doflow/` root instead
  of a harness-specific directory. Native harness projections remain at their declared paths.

## [1.8.2] - 2026-09-18

### Fixed

- Codex `UserPromptSubmit` hooks now emit the native `hookSpecificOutput` envelope instead of the
  Claude-style top-level payload, preventing invalid user-prompt submit JSON.

## [1.8.1] - 2026-09-17

### Fixed

- `code_quality_checker.py` review-policy resolution (`load_policy`, the three-tier
  `review-policy.json` merge) is restored after an unreleased regression; `--json` output
  reliably carries the `policy` block again.
- The SessionStart hook (`session-context.sh`) no longer crashes on a repository with zero
  commits: `git log | jq -R . | jq -s .` piped through a trailing `|| echo "[]"` fallback could
  double-emit `[]\n[]` under `pipefail`, which `--argjson` rejected. The commit list now builds
  from captured output in a single `jq` call.

## [1.8.0] - 2026-09-16

### Added

- Chain artifacts now carry governed diagrams, with `doflow-run render-diagrams` as an optional
  seam that renders a fenced Mermaid block to an image without touching the committed Markdown.
  `DIAGRAM_GUIDE.md` sets per-type node and edge ceilings measured against a real corpus rather
  than chosen for roundness, and `render-audit` regenerates `audit.md` from the orchestration
  journal. The renderer is an optional dependency DoFlow never installs: absent, the verb reports
  how to obtain it and exits 0, because a missing optional capability must not read as a broken run.

- A feature may now author its C4 diagrams in PlantUML under `design/c4/` and have them projected
  into `design.md` §2, via `doflow-run render-puml` and the new `plantuml` external tool. The
  projection is lossy by design and refuses rather than degrades: a macro outside the recognized
  set — 20 element, 4 boundary and 18 relationship macros, verified against PlantUML 1.2026.8
  rather than transcribed from its docs — stops the projection naming the macro, file and line,
  because a skipped macro would emit a diagram carrying fewer elements than its source with nothing
  revealing the loss. Authoring C4 this way is opt-in per feature; a feature without `design/c4/`
  writes §2's Mermaid by hand exactly as before.

## [1.7.0] - 2026-09-14

### Added

- `doflow install` now says when an MCP selection is unchanged from the one already recorded. The
  same line was printed whether the selection came from an explicit `--mcp`, from the manifest, or
  from a genuine change, so a redundant `--mcp` was indistinguishable from a load-bearing one and the
  flag read as required when it is only ever an override. The resolution order is unchanged —
  explicit `--mcp`, else the recorded selection, else none on a first-ever non-interactive install —
  and so is what gets installed; only the output admits the flag did nothing. The note requires a
  *recorded* selection rather than merely an unchanged one, because a first-ever install whose
  selection happens to equal the whole catalog is also "unchanged" against that baseline and has no
  record to be unchanged from.

## [1.6.0] - 2026-09-14

### Added

- `doflow install --adopt` records ownership of a resource that exists with no ledger record, instead
  of refusing it. Codex's three native components — config entries, agent files and `hooks.json` —
  each refused such a resource and consulted no flag, so a tree written before the neutral ledger
  existed had no way back into management: the condition blocking the install was the condition an
  install had to run to clear, and `reconcile`, written to heal ownership drift, is refused by the
  same gate. `--adopt` is orthogonal to `--force` rather than a stronger form of it — adopt answers
  "there is no record", force answers "the record disagrees" — and the two compose. A codex dry-run
  decomposes cleanly across them: 28 conflicts with neither flag, 7 with `--force`, 21 with
  `--adopt`, 0 with both. Adoption never overrides a record that contradicts the bytes on disk; that
  stays a conflict.

### Changed

- `core-implementer`'s agent specification gains a seven-rung laziness ladder, the root-cause rule,
  and the working rules on unrequested abstractions and deliberate simplifications. The spec said
  what the agent is for and would not do, but nothing about how much code to write. The climb runs
  after understanding the problem, never instead of it: the smallest change in the wrong place is a
  second bug, not a small diff.
- `do-diagnose`'s complexity example drops its LaTeX delimiters. Agent specifications are handed to a
  subagent as plain prose with no renderer, so the Unicode superscript is the correct form and the
  skill was the outlier; both occurrences in the shared tree now agree.

## [1.5.2] - 2026-09-10

### Fixed

- `--force` was parsed, threaded onto the lifecycle view and into its adapter context, and consulted
  by `planTree`'s conflict predicate — while six of the eight adapters omitted it from their own
  `planTree` call. `planTree` declares `force = false` as a parameter default, so those calls silently
  received `false` in place of the user's flag, and nothing errored because a missing optional
  argument is legal JavaScript. The effect was that `doflow install --force` could not clear a single
  conflict on claude, opencode, pi, kiro, copilot or antigravity, leaving no supported path to
  reinstall over a tree whose ownership records had drifted — `reconcile`, the command written to heal
  exactly that drift, is refused by the same gate. Forwarding now follows the codex form,
  `!removing && context?.force === true`: force heals drift on apply, and a hand-edited file is never
  deleted on removal, forced or not. `antigravity` additionally needed `force` threaded through
  `planTrees`, whose signature did not carry the context the other adapters already had.
- `gemini` forwarded `force` ungated, handing it to the remove path as well. It was one of only two
  adapters forwarding the flag at all and so read as the reference implementation; the guard added
  with this fix found it. That defect predates this change and would have outlived it.

## [1.5.1] - 2026-09-10

### Fixed

- Five declared closed sets — `RUN_STATES`, `EVIDENCE_STATUSES`, `POLICY_STATUSES`,
  `RESOLUTION_REASONS` and `DERIVATIONS` — were frozen, exported and read by nothing, while every
  value they govern was written as a bare literal: documentation shaped like enforcement, and a
  second source of truth nothing reconciled against the first. Each is now consulted where its own
  module's risk lies. A typo in a run-state write produced a run that silently stopped responding to
  stage completions, since every branch tests `!== 'RUNNING'` or `=== 'COMPLETED'`. A registry status
  outside the policy set was carried onward as though it were real — that value is the one
  `renderPolicy` does not compute. An unrecognised evidence status read from disk had no safe
  default, because treating it as active would un-retire superseded evidence back into readiness and
  treating it as superseded would retire evidence nobody retired, so it is now refused by name rather
  than guessed at. An undefined resolution reason rendered identically to a defined one, hiding a
  resolver defect as a fact about the file. And a misspelled command derivation degraded into "not
  declared" without failing.

## [1.5.0] - 2026-09-10

### Added

- `doflow indicators` — workflow indicators derived from the orchestration record, exposed
  through both dispatch layers. Reports per-stage latency, gate waits separately from machine
  time, stage outcomes, backfilled stages and rerun counts, grouped per task class, and states
  in its own output what it cannot measure. Deliberately not folded into `stats`: a run-ledger
  record names no task, stage or class, so the question is not answerable from that file.
- Pre-branch intent: discovery reads an intent document when given its path, with a shipped
  template and the convention documented. Intents are unnumbered and sit outside the feature
  directory — an intent never built would consume a feature number and leave a gap.
- Review policy resolved from three tiers, with a generated `review-policy.json` artifact and a
  fallback to the working directory when the target resolves no policy. The prose points at the
  policy rather than re-transcribing its thresholds, and a guard prevents re-transcription.
- The evaluation corpus under `bench/` is tracked again, with its guard restored and a `parity`
  command gating the committed baseline against the committed corpus.
- Offline validation for `bench/native`, which its README already claimed existed — including the
  assertion that every case starts from a fixture that fails its own checks, since a case whose
  fixture already passes cannot measure anything and reads as a genuine PASS in a live run.

### Fixed

- The upstream format-drift watcher had been deleted while its scheduled workflow still invoked
  it. Restored, plus a guard that every `npm run` reference in a workflow resolves in
  `package.json` — one check that would have caught three separate instances of this class.
- A bench assertion-scope mismatch silently failed 15 shipped assertions across four skills
  whenever a run produced artifacts but no transcript. The gate was narrowed by scope rather than
  removed.
- `leak-scan --path <directory>` read no file yet serialized `findingsCount: 0` and exited 0 —
  indistinguishable from a genuinely clean scan for the JSON consumer. The report now carries
  `scannedCount` beside it.
- A tool-lifecycle wrapper could plan and execute an install in a single call, bypassing the
  confirmation `doflow tools` requires between the two steps. Removed; nothing called it.

### Changed

- `docs/capability-map.md`'s generated regions are compared against the registry cell by cell
  again. The generator, its npm script and the byte-for-byte guard had all been deleted while the
  `BEGIN/END GENERATED` markers stayed, leaving two regions of a shipped page announcing
  themselves as machine-written while hand-maintained with nothing checking them. The comparison
  is restored without restoring the generator.
- `docs/refactor-plan.md` is marked a historical record rather than open work, and records that
  its stage numbering runs 1–5 then 7.
- Guidance no longer tells readers to invoke a runtime helper by name; the seam's `validate` verb
  takes the same flags and the helper is not on `PATH`.

## [1.4.0] - 2026-09-08

### Added

- `design.md`/`specs.md` split into three chain artifacts — `design.md` (ADR-style narrative),
  `specs.md` (interface contracts only), and new `data-model.md` (entity/data model plus
  sequence/data-flow diagrams) — with `plan.md`'s path flattened from `plan/plan.md` to the
  feature root for newly-scaffolded features. `do-design` and `do-plan` read/write the new
  layout; guards and the chain-test fixture retargeted to it.

### Fixed

- The evidence ledger had no way to retire a stale item, so a task's own later implementation
  stage editing files its earlier discovery/design evidence described could permanently block
  `readiness` from ever returning `READY` again. Added `evidence --action supersede`, mirroring
  `claims.js`'s existing `retract`/`supersede`.

## [1.3.2] - 2026-09-07

### Fixed

- `orchestrate complete-stage`/`handoff` silently dropped `--invariants` at both the CLI dispatch
  and the internal readiness closure, unlike the standalone `readiness` verb which already
  forwarded it. No shipped skill was blocked by this (`invariants_captured` accepts `--scope` as
  an equally valid documented substitute), but a caller stating invariants specifically had that
  value discarded rather than recorded.

## [1.3.1] - 2026-09-07

### Fixed

- `do-implement` never recorded its own orchestrated stage completion, permanently blocking
  `bug`/`refactor`/`dependency-change`/`trivial-edit` workflow runs at the `implementation` stage.
  `do-brainstorm` and `do-execute-plan` migrated their remaining hand-rolled
  catch-up/complete-stage/annotate sequences onto the `handoff` API introduced in 1.3.0.

## [1.3.0] - 2026-09-07

### Added

- Evidence items can declare `establishes` (which readiness requirement they satisfy) and a typed
  `observation` (`{command, exitCode}`); claims can declare a `role` (e.g. `root-cause`). Kind
  alone no longer satisfies a readiness requirement.
- `readiness` and orchestrated stage completion take `--mode workflow|standalone`; every report
  carries a `stageEntry` decision (`ENTER`/`GATHER_FIRST`/`ASK_USER`/`STOP`) computed once by the
  runtime instead of re-derived per skill.
- `orchestrate complete-stage` takes `--result passed|failed`. Stage nodes record
  `executionStatus` (`completed`/`imported`) separately from `outcome`, so a stage `catch-up`
  backfills can never imply a verification nobody ran.
- New `orchestrator.handoff()` runtime call collapses the classify → catch-up →
  complete-stage/annotate sequence several skills previously spelled out by hand
  (`WORKFLOW_HANDOFF.md`).
- The shared `pre-implementation-gate` hook accepts a normalized `doflow_event` envelope from an
  adapter that has already decoded its native event, alongside the existing per-harness parsing.
- Failing or truncated verification checks persist their full output under
  `.doflow/state/verification/logs/` (`logPath`) and extract failing test identifiers
  (`failedTests`) from the untruncated stream; a repeated command within one verification run
  executes once.
- `doflow doctor` opens with an effective-identity block: installed source version, project root
  and git identity, and which capabilities actually have an answering provider.
- Plugin manifest versions (Codex/Claude/Copilot) are now projected from `package.json` by
  `src/release/sync-plugin-versions.js`, wired into the npm `version` lifecycle.
- Chain-artifact conventions are declared once and their transcription is guarded.

### Fixed

- Evidence freshness is measured against current file content, not only Git commit/dirty state,
  and `readiness` and orchestrated stage completion now share one evaluation — the two could
  previously disagree on the same evidence.
- Evidence, claims, and the workflow run file persist through a locked, revisioned read-merge-write,
  closing a lost-write case where two overlapping writers could silently collapse to one; evidence
  and claim ids are collision-resistant across processes.
- Capability routing builds an argument vector for execution instead of an interpolated shell
  string, so a routed query can no longer be interpreted as shell syntax; Semble routing uses the
  MCP tool's actual `repo` parameter; `native.test` health reflects whether the project's own
  manifests declare a test command instead of always reporting healthy.

### Changed

- `npm test` now runs `node --test test/` directly. The `scripts/` wrapper tooling (test runner,
  capability-map generator, format-drift watcher) was removed along with its guard coverage;
  `docs/capability-map.md` is hand-maintained.
- Adapter-owned normalization (Codex's native-projection shape, Gemini's hook-trust computation)
  moved out of the shared adapter/lifecycle modules into each adapter's own code.
- The always-loaded guidance budget guard gained a companion check measuring loaded context per
  task class (skill entry plus references, summed per workflow), with per-class drift rails.

### Removed

- The bench-only worktree sandbox manager (`src/runtime/worktree.js`) and its guard coverage, no
  longer needed with the eval corpus staying untracked.

## [1.2.1] - 2026-09-03

### Enhanced

- **Skill Creator Optimization across 11 Core Skills:**
  - Hardened frontmatter `description` fields with pushy triggers and clear operational boundaries to eliminate model undertriggering.
  - Grounded prompts with "Explain the WHY" architectural rationale across `do`, `do-brainstorm`, `do-design`, `do-plan`, `do-execute-plan`, `do-diagnose`, `do-document`, `do-flow`, `do-git`, `do-implement`, and `do-test`.
  - Added strict URL validation for deep web research citations in `do-document`.
  - Explicitly prohibited placeholder stubs (`// TODO: implement`) and mock exceptions in `do-implement`.
  - Enforced Mermaid flowchart rendering for C4 diagrams in `do-design` for universal viewer compatibility.
  - Verified against the quantitative benchmark suite (`bench/runner.js`) with 4 improved metrics and zero regressions.

## [1.2.0] - 2026-09-03

### Added

- **Structured feature trail for the chain:** `WorkflowOrchestrator.catchUp()` as the single mechanism every chain skill uses to position a run, backfill non-mutating stages, and disambiguate two-occurrence stages (`do-test` in bug/refactor) — replacing six bespoke, independently-buggy implementations. Splits `design.md`'s interface contracts into `specs.md`, and adds `render-audit.sh` to project the orchestration journal into `audit.md`.
- **Tiered lifecycle policies:** every `lifecycle.json` policy now carries a `tier` (`core` — must stay universal across every integrated harness — vs `enhanced` — best-effort per harness) instead of reducing to the cross-harness intersection.
- **Heredoc blanking in do-code-review's complexity analyzer:** shell/Ruby/PHP heredocs are now correctly blanked before complexity analysis, fixing false-positive complexity counts from prose inside heredoc bodies.
- **Always-on context7/sequential-thinking in do-brainstorm and do-design:** both skills now unconditionally consult context7 (library/framework/API references) and sequential-thinking (multi-step/cross-domain reasoning), gated only by their own trigger condition, never by a flag.

### Fixed

- Hardened the catch-up primitive's stage-id validation and terminal-state handling, closing regressions found across five rounds of review on the structured-feature-trail work.

### Changed

- Normalized the hook runtime into a harness-agnostic canonical policy library (`core/harnesses/shared/hooks/policies/`), with claude/codex/gemini/kiro front doors rewritten as thin dispatchers; consolidated remaining front-door duplication and fixed a shared-library install gap that left the new library unreachable in a real install.

## [1.1.1] - 2026-08-25

### Added

- **Design Template Scaffolding for Database Schemas:**
  - Added Mermaid `erDiagram` visual scaffolding to `core/shared/templates/doflow/design-template.md` under `### Database Schemas (ORM / DDL)` to illustrate entity relationships, keys (PK, FK, UK), and cardinalities at a glance.
  - Enhanced table definitions into a structured Table Catalog (Table, Purpose, Primary Key, Foreign Keys & Relations, Key Indexes, Schema / ORM File).
  - Updated technical scaffolding documentation in `core/shared/guidance/references/ARTIFACT_FORMAT.md` §7.
  - Added regression test guard in `test/guards/docs.test.js`.

## [1.1.0] - 2026-08-24

### Added

- Structure refactor (docs/refactor-plan.md, stages 1-5), behavior-preserving throughout — proven by a 16-cell byte-identical install matrix across all eight harnesses and both scopes:
  - Registry family renamed `core/registry/*.yaml` to `*.json` (hard cutover; contents were always JSON).
  - CLI extracted from the 1215-line `bin/doflow.js` monolith into `src/cli/` (nine command handlers behind one `COMMANDS` table; three duplicate adapter-registry constructions collapsed into `buildAdapterRegistry()`); new cli-boundary guard.
  - Harness path facts declared in `harnesses.json` (`{base, segments}` per scope) and resolved via `src/helper/harness-paths.js`; adapters keep only justified logic residue; new G-Paths guard probes real installs against declarations.
  - `docs/capability-map.md` registry-derived regions now generated by `npm run gen:capability-map` between managed markers; G8 flipped from cell-compare to render-diff-empty.
  - Upstream format-drift watcher: `npm run drift` fingerprints the evidence URLs behind every capability claim (87 claims / 59 URLs derived from the registries); weekly CI opens one tracking issue on drift; auth-walled claims stay issue-tracked via a default-deny allowlist.
- Opt-in installer flags: `--permissions` projects the destructive-command blocklist into OpenCode's `permission.bash` (derived from the single authored Claude deny list); `--statusline` projects `doflow-statusline.sh` plus the managed `statusLine` key for Claude Code.
- Antigravity native hooks: pre-implementation gate as a documented-contract shim under `.agents/hooks.json`, plus a Stop-event stop-check shim mirroring Claude's gate semantics onto the documented `{decision:"continue"}` contract (fail-open-always; optional transcriptPath); `hooks.antigravity` moves different -> supported.
- Copilot plugin manifest at `core/.plugin/plugin.json`: skills-only, fully truthful today (declarative component paths; `.plugin/` is the real check location). Pi packaging assessed and declined with rationale in docs/distribution-notes.md.
- Optional dense/rerank retrieval slots in models.json: registry-validated, routed through the existing PATH-probe seam; absent = byte-for-byte current behavior.
- Orchestrator context-modes + event-bus design spec (docs/specs/orchestrator-context-modes.md) — implementation staged in the spec.

### Fixed

- Antigravity removal never deleted copy-tree files (`runTreeChanges` routed removals through applyTree); verification now journals real deletions.
- Antigravity was not installable end-to-end: lifecycle policy mappings, dir-per-file agent layout, and adapter layout passthrough all landed.
- Registry truth corrections from official-docs research: copilot settings supported / plugin different, opencode agents supported, codex PermissionRequest prose.
- Windows CI leg: ~95 failures root-caused and reduced to one flaky spawn class (exec-bit gates refusing hook installs on win32 was a product bug; plus .gitattributes EOL normalization, USERPROFILE redirects, separator-tolerant assertions). Leg stays informational pending runner-variance diagnosis (#11).
- Release workflow parsed-fail on every branch push (`needs:` reached into a reusable workflow's internal jobs); fixed at the source.

### Changed

- Documentation site now uses the Dracula theme.

## [1.0.1] - 2026-08-22

### Changed — MCP selection defaults to none for non-interactive installs

- `doflow install` without `--mcp` and without a TTY now registers **zero** MCP servers (was: the
  full catalog). Third-party servers are opt-in; a notice names the flag. Interactive installs are
  unchanged (checkbox, pre-seeded with the catalog).
- A remembered selection that ends up empty stays empty across updates and catalog reshuffles;
  the full catalog is never silently resurrected.

### Added — MCP selection keywords

- `--mcp all` adopts the whole catalog; `--mcp none` persists an explicit empty selection.
  Keywords cannot be combined with server names or with each other.

### Added — control-plane capabilities

- Content-addressed object store (`src/state/cas.js`); `doflow.lock` — a
  resolved-selections pin written by install/update/remove with reviewable diffs
  (`src/state/lockfile.js`); ledger v2 (additive: v1 ledgers stay readable, writes carry a
  tombstone log); `models.yaml` registry shell (providers × roles).
- `doflow reconcile` converges observed state onto the lock pin — drift report,
  CI-friendly `--dry-run` (exit 1 on drift), `--json`, confirmed heal. Claim relocations journal
  tombstones; stale copies are swept only when bytes still match the last-verified fingerprint.
  Fixed two latent bugs: removal left empty directory skeletons; a forced update silently skipped
  hand-edited destinations instead of restoring them.
- `WorkflowOrchestrator` + `doflow orchestrate` — deterministic stage/gate
  state machine over the workflow registry; human gates pause runs; source-mutating gated stages
  evaluate live readiness (anything but READY refuses); optional stages skip with anchored gates;
  run journals survive process death.
- Structure-aware markdown chunker; content-addressed guidance index under
  `.doflow/index/` (incremental rebuild by sha256); `doflow retrieve` (BM25, lexical-only until a
  dense provider is declared); @import-derived graph expansion (`viaGraph`); golden hit@k eval gate
  in `npm test`.
- Provider tiers in models.yaml; `doflow model-role` resolves roles to ranked,
  availability-annotated providers (`--exclude` implements cross-family review).
- Eighth harness adapter — **Antigravity CLI** (`agy`): managed AGENTS.md section
  (project), skills at `.agents/skills`, shared agents, locator seam, MCP via `.agents/mcp_config.json`
  / `~/.gemini/config/mcp_config.json` with remote `serverUrl` rewrite. Global instructions and
  user-scope skills are intentionally out of scope (documented contradictions/shared-file hazards).
- Copilot CLI hook surface recorded as `different` with per-event payload-coupling notes —
  nothing projected until its stdin schemas are verified live.

## [1.0.0] - 2026-08-21

First stable release. The beta line closes here: semver orders 1.0.0-beta.8 below 1.0.0, so this
promotes that line rather than starting a new one.

### Added
- Shell, YAML/JSON and OpenAPI review dispatch in `do-code-review`, plus a `leak-scan` verb
  reporting DoFlow's own vocabulary in files that ship.
- Claim lifecycle verbs `retract` and `supersede`, so an obsolete conclusion stops blocking the
  readiness gate without anyone editing state JSON.
- `verify --plan-path`, making a feature plan's `doflow-verification` override reachable from the
  CLI for repositories with no build manifest.

### Changed
- **Evidence freshness is now evaluated, not merely stamped.** The read half of the mechanism had
  no production caller, so every recorded item stayed `FRESH` for ever and the claim status
  `invalidated` could not occur. Gates that passed on evidence whose files had since changed will
  now report it.
- Evidence locators are checked for resolvability at write time, not just for shape.
- `code_quality_checker.py` accounts for every file it walks and reports partial coverage rather
  than averaging only what it recognised.
- Analysers no longer count keywords inside comments or string literals, and `pr_analyzer`'s
  case sensitivity is declared per rule rather than applied to all.
- `git-state` promotes a pre-release instead of bumping past it, checks tag availability before
  proposing one, measures integration distance against the remote-tracking ref, maps task classes
  onto branch prefixes it can classify, and chooses its base tag by version rather than by commit
  distance — the two diverge after any merge, so a release ritual made the older tag win.
- The `scaffold`, `trace` and `verification` runtime modules are grouped into directories, and the
  repository root is computed in one place.

### Fixed
- Absolute home-directory paths removed from all 181 tracked files that carried them, with a guard
  covering the whole tree.
- Chain artifacts under `agent-docs/doflow/` are versioned; they were excluded by a rule written for
  bench output.



### Added
- `doflow claim --action retract` and `--action supersede` (with `--replaced-by`). An obsolete claim
  that turned `conflicted` used to leave a hard `BLOCKED` on the readiness gate with no way out
  except hand-editing state JSON. Both are additive terminal states: the statement and its evidence
  links survive, and a terminal claim is no longer re-derived from its evidence on the next read.
- `doflow leak-scan --path <file>…` — reports DoFlow's own process vocabulary (`FR-###`, `US#`,
  `agent-docs/`, chain artifact names) in files that ship. One implementation, two callers: the
  Claude Stop hook scans the turn's edited files, `/do-code-review` scans the reviewed set.
- `doflow verify --plan-path <path>` — the `doflow-verification` override block in a feature's
  `plan.md` was fully implemented but unreachable from the CLI, so a specs-and-scripts repository
  with no build manifest could not declare its own verification commands.
- `do-code-review` gains Shell (`languages/shell.md`) and declarative YAML/JSON/OpenAPI
  (`content-types/config.md`), with matching analyser paths. Declarative files deliberately report
  no complexity, function count or SOLID verdict — those readings do not exist for config data.

### Changed
- Evidence with `extracted` provenance is now checked for **resolvability**, not just locator shape.
  A locator naming a line past end-of-file, a missing file, or an absent symbol is refused at write
  time, naming what the file actually offers; one refused item still discards the whole batch.
- The readiness gate reports supporting evidence whose locator no longer resolves, kept distinct
  from *stale*, and appended to the verdict so it cannot be overwritten by it.
- `code_quality_checker.py` accounts for every file it walks. It previously enumerated only
  recognised extensions and dropped per-file errors before averaging, so a change of nineteen YAML
  files and two TypeScript files reported "Files Analyzed: 2" and a score from the two. Results now
  carry `files_skipped`, `skipped[]` with a reason each, and a `coverage` of `complete`/`partial`.
- `ReadinessEngine` takes `projectRoot` separately from `repoRoot`: the latter locates the readiness
  templates in the DoFlow install, and resolving another project's evidence locators against the
  install was wrong in every case where the two differ.

## [1.0.0-beta.8] - 2026-08-19

### Added

- **Universal harness integration (`013-universal-harness-integration`).**
  - Added official Google Antigravity plugin bundle (`core/.antigravity-plugin/`) packaging `plugin.json`, `hooks.json`, and `mcp_config.json`.
  - Built JSON stdin/stdout streaming lifecycle hook runner (`core/harnesses/shared/hooks/stream-hook-runner.js`) supporting `PreToolUse`, `PostToolUse`, `PreInvocation`, `PostInvocation`, and `Stop` hooks with sub-20ms latency and fail-safe fallback.
  - Added target aliases `antigravity` and `agy` in `src/install/targets.js` mapping to Gemini / Antigravity project-scoped root `.agents/` projection.
  - Unified `mergeHooks` in `src/helper/settings-merge.js` across Claude Code, OpenAI Codex, and Google Gemini / Antigravity to preserve custom user hooks on install.
  - Added full 4-role specialist agent persona matrix (`system-architect`, `core-implementer`, `quality-guardian`, `research-writer`) in `core/shared/agent-specs/`.
  - Added cross-harness test suite (`test/install/universal-harness.test.js`, `test/hooks/stream-hook-runner.test.js`) with 646 passing tests.

## [1.0.0-beta.7] - 2026-08-19

### Added

- **Runtime flow completion (`011-runtime-flow-completion`).**
  - Added `retrieval-plan` runtime verb (`--action declare|report`) supporting 4-state vocabulary (`RETRIEVED`, `EMPTY`, `UNREACHED`, `UNVERIFIED`) and cached per-provider freshness probing.
  - Added `outcome` runtime verb (`--action record|show`) with closed terminal state records (`COMPLETED`, `BLOCKED`, `ABANDONED`, `INCONCLUSIVE`), zero-evidence completion refusal, and workflow-learned terminal stage gating.
  - Wired readiness checks, standalone exemptions, and context-pack evidence compilation across all stage skills (`do-implement`, `do-design`, `do-plan`, `do-execute-plan`, `do-code-review`, `do-document`, `do`).
  - Added Guard G17 (`test/guards/verb-reachability.test.js`) asserting all 25 dispatcher verbs have callers or allowlist rationales.
  - Added capability router freeze and hook independence assertions (`test/guards/frozen-behaviour.test.js`).
- **Enhanced requirement & design templates (`012-enhanced-requirement-template`).**
  - Enhanced `requirement-template.md` with hierarchical user story headings (`### Story X.Y: Title (P#)`) in §2 and Gherkin BDD scenario checklist blocks (`Given` / `When` / `Then`) in §6.
  - Enhanced `design-template.md` with dedicated technical scaffolding for REST Endpoints, Repository Patterns (`interface` → `concrete` → `mock`), Database Table Schemas, and UX Design Tokens.
  - Updated `ARTIFACT_FORMAT.md` authoring rules with story hierarchy and technical anchor routing conventions.
  - Added automated guard tests in `test/guards/docs.test.js` validating template structures.

## [1.0.0-beta.6] - 2026-08-19

### Refactored

- **Backend modularization and subtractive cleanup (`010-refactor-backend`).**
  - Deleted 4 unreachable runtime modules (`retrieval-bridge.js`, `context-router.js`, `evidence-normalizer.js`, `benchmark.js`; `-683` lines); added executable module reachability guard G16 (`test/guards/module-reachability.test.js`).
  - Reduced `bin/doflow.js` (1528 → 1003 lines); delegated 8 runtime verb handlers to backing `src/runtime/*.js` modules with `src/runtime/cli-result.js` to eliminate cycles.
  - Relocated Codex and Gemini harness modules behind `src/adapters/codex/` and `src/adapters/gemini/`; extracted generic TOML parser to `src/helper/toml.js`; moved `lifecycle-view.js` to `src/lifecycle/view.js`.
  - Unified all 7 harness adapters with a uniform `create<Name>Adapter()` factory export.
  - Partitioned `src/` top-level namespace into `src/helper/` (cross-layer primitives) and `src/install/` (installer domains); `src/` top level now contains only directories.
  - Deduplicated hook verification into `src/adapters/hook-commands.js`.
  - Decomposed oversized runtime modules (`verification.js`, `scaffold.js`, `trace.js`) while strictly keeping ledger write atomicity in `trace.js` per G12.
  - Reorganized all 43 test files into domain module directories mirroring `src/` (`test/adapters/`, `test/lifecycle/`, `test/runtime/`, `test/registry/`, `test/state/`, `test/helper/`, `test/install/`, `test/e2e/`).
  - Added `docs/how-doflow-work.md` and registered it into MkDocs navigation.

## [1.0.0-beta.5] - 2026-08-19

### Added

- **`doflow-run`'s Node-CLI resolution now finds a working checkout without `npm link`.**
  `resolve_node_cli` walks up from `$PWD` (not only from the dispatcher's own location) and falls
  back to `$HOME/.doflow/runtime` when a project's local `.doflow/` exists but lacks a materialized
  `runtime/`. Two new diagnostics distinguish the remaining failure modes: `unlinked-checkout` (a
  `bin/doflow.js` found nearby, names `npm link` as the fix) and `stale-runtime` (a resolved
  `runtime/` copy that's drifted from the working tree, caught via its stderr rather than surfaced
  as a raw registry dump).

### Fixed

- **`/do-execute-plan` now actually writes `state.md`.** The cross-session execution record
  `MODE_Task_Management.md` already described was never instructed in `do-execute-plan/SKILL.md`
  itself — it read and wrote nothing. Step 1 now reads it on resume; a new step creates/updates it
  at every phase checkpoint.
- **`do-git-state.sh --next-version` no longer crashes on a semver pre-release tag.** A base tag
  like `v1.0.0-beta.4` left an unstripped `-beta.4` suffix in the patch-bump arithmetic, crashing
  with a bash `invalid arithmetic operator` error instead of returning JSON.

## [1.0.0-beta.4] - 2026-08-18

### Added

- **One runtime seam between skills and the runtime.** Every runtime call a skill can make now goes
  through a single dispatcher, `.doflow/scripts/doflow/bin/doflow-run`, which owns the whole verb
  namespace and decides per verb whether a shell helper or the Node CLI serves it. Skills never name
  a helper. A verb-free locator shim is projected into every harness's own `bin/`, so adding a verb
  never edits seven files.
  Skills reach the dispatcher by **walking up from the working directory** to the nearest
  `.doflow/`, then `$HOME/.doflow`, then exiting 2 with a message naming both. Not by a
  repo-relative path: a relative path in a shell command resolves against the user's project root,
  not the skill's directory, and an earlier attempt that assumed otherwise broke all 27 call sites.
- **The Node runtime is projected into `.doflow/runtime/`.** `bin/`, `src/` and `core/registry/` are
  installed alongside the dispatcher, mirroring the repository layout so the modules' own root
  resolution finds the registries unchanged. Without this, eleven verbs — `readiness`, `evidence`,
  `claim`, `verify`, `classify`, `workflow`, `scaffold`, `route`, `trace`, `capabilities`,
  `discover` — answered `cli-not-found` after `npx @khoavu882/doflow install`, because npx leaves no
  package behind and the install directory is not inside a checkout. Zero runtime dependencies;
  ~1 MB.
- **Task-class workflows with caller fit-checking.** `core/registry/workflows.yaml` declares nine
  classes — `feature`, `bug`, `refactor`, `review`, `research`, `documentation`,
  `dependency-change`, `operations`, `trivial-edit` — each resolving to ordered stages naming skills
  that already exist. A class is proposed by the model and validated against the registry; an
  unrecognised one is rejected with the valid set rather than coerced into a default. `/do-flow` is
  class-aware: a review enters no implementation stage, research requires no implementation
  readiness, and `documentation` sequences repo documentation authoring (`do-document` → `do-test`
  → `do-code-review`) without forcing code-editing pipelines.
- **Caller fit-checking on `doflow classify`.** `doflow classify --task-class <class> --calling-skill <id>`
  validates that the proposed workflow contains a stage for the calling skill, preventing silent
  workflow misalignments (e.g. `do-diagnose` running under `research` which lacks an analysis stage).
  Rejections report actionable hosting classes that *can* accommodate the caller. Calls omitting
  `--calling-skill` accept for backward compatibility while honestly reporting `fit.state: NOT_EVALUATED`.
- **A risk-scaled verification contract.** `core/registry/verification.yaml` declares nine check
  tiers selected by one of four risk levels, which also sets the recovery-retry bound. The contract
  is compiled and reported *before* anything runs; the verdict is produced after. A required tier
  that was never evaluated yields `INCONCLUSIVE` rather than a verdict invented over missing
  evidence.
- **An evidence ledger with a write path, and four reachable readiness states.** Evidence is
  appended in validated batches, claims are supported only through linked evidence, and readiness
  reports one of `READY`, `NEEDS_EVIDENCE`, `NEEDS_USER_DECISION`, `BLOCKED`.
- **`/do-execute-plan --scaffold`** turns requirement + design + plan into signatures, types and test
  stubs under `agent-docs/doflow/<slug>/scaffold/`, never touching the source tree. Idempotent,
  refuses to overwrite a hand-edited file, and reports what it skipped as prominently as what it
  produced.
- **A committed evaluation harness** under `bench/`: 33 cases across all thirteen skills, run in
  isolated git worktrees. Each run records the sha256 of the skill file it actually read, so a run
  that resolved the globally installed copy — which differs from source in 12 of 13 skills — is
  rejected rather than silently averaged in.

- **Four new install targets — GitHub Copilot CLI, Kiro, OpenCode, and Pi Coding Agent —
  reaching CLI-level parity with the existing Claude/Codex/Gemini targets.** `--target` now
  accepts `copilot`, `kiro`, `opencode`, or `pi` alongside the existing three, each with its own
  registry declaration, capability contract, and dedicated adapter:
  - **Copilot** writes `.github/copilot-instructions.md` (project only — Copilot documents no
    global instructions file), skills to `~/.agents/skills` / `.agents/skills`, custom agents as
    `.agent.md` files to `~/.copilot/agents` / `.github/agents`, and MCP servers to
    `~/.copilot/mcp-config.json` / `.mcp.json`.
  - **Kiro** projects the full DoFlow guidance tree as steering files under `.kiro/steering/`
    (workspace wins over global on a naming conflict), skills to its own dedicated
    `.kiro/skills/` / `~/.kiro/skills/` system (`SKILL.md` + frontmatter, the same open Agent
    Skills format DoFlow already authors), agents to `.kiro/agents`, MCP to
    `.kiro/settings/mcp.json`, and real hooks — `SessionStart`, `PreToolUse` (pre-implementation
    gate and MCP-tool guard), and `Stop` — with no trust-gating step, unlike Codex.
  - **OpenCode** and **Pi** now materialise their own skills trees (`~/.config/opencode/skills` /
    `.opencode/skills` and `~/.pi/agent/skills` / `.pi/skills` respectively) instead of pointing
    at Claude's, following the same copy-tree-and-marker-merge shape every other adapter uses.
- `doflow status` now reports hook-wiring status (`active` / `installed-pending` / `absent`) for
  every harness that declares hooks — previously this was hardcoded to Codex only.
- Two new registry guards enforce the "adding a harness" contract mechanically: a declared
  harness must have an adapter module, exactly one `contracts.yaml` entry, and a valid
  `--target` id, and must be wired into every adapter-dispatch call site — not merely exist on
  disk. Both guards were confirmed to actually fail by deliberately breaking the contract and
  reverting.

### Removed

- **The parallel Python runtime is deleted.** `compiler.py`, `doctor.py`, `doflow.sh`, and the seven
  runtime modules behind them are gone; JavaScript under `src/runtime/` is the only runtime. The two
  implementations were compared by executing both before anything was removed. `do-code-review`'s
  own analyzers are Python and are untouched.
- **`--contracts` is replaced outright by `--scaffold`** — no alias, no deprecation window. The old
  flag named a narrow cross-service behaviour; the new one is driven by the chain artifacts and
  writes only under the feature directory. `templates/doflow/contract-doc-template.md` is renamed
  `external-contract-template.md`, and its `contract-doc:` field to `external-contract:`.

- **The skill flag surface drops from 33 flag/skill pairs across 20 names to 18 across 14.**
  **This is a breaking change** to every skill's invocation surface. The removed flags are
  absorbed, not dropped — the behaviour each one requested now applies unconditionally or is
  derived:
  - `--validate`, `--trace`, `--iterations`, `--tools` and `--sync` are gone because readiness
    gating, run-ledger tracing, recovery bounds, capability routing and ledger-backed state are
    always on. There is nothing left to opt into.
  - `--type` on `/do-diagnose` is gone: the investigation mode *is* the task class, and the
    classifier settles it. `--focus` remains for narrowing to a domain within that class.
  - `--type` and `--coverage` on `/do-test` are gone: which tiers run, and whether coverage runs
    with them, follows from the risk-scaled verification contract rather than from the caller.
  - `--format` on `/do-design` is gone: `ARTIFACT_FORMAT.md` §4 already fixes the diagram and
    section shape of `design.md`.
  - `--strategy` on `/do-brainstorm` and `/do-plan` folded into `--depth`, which is now
    `shallow|normal|deep` on both — two overlapping breadth knobs on one skill.
  - `--next`, `--phase N`, `--all` and `--resume` on `/do-execute-plan` collapse into
    `--scope next|phase:N|all|resume`, and `--review`/`--no-review` collapse into `--review`,
    on by default, with `--review=false` to skip.
- **`core/shared/guidance/FLAGS.md` is no longer a flag list.** It is the always-loaded statement
  of what the runtime does unconditionally; `--focus` is the one flag it still documents, because
  it is the only surviving flag that is not local to a single skill.

### Changed

- **Readiness is a four-state contract, not a numeric confidence.** Every numeric-confidence output
  path is removed. A gate reports which prerequisites are unmet and why, rather than a score.
- **Guidance and skill prose were rewritten against a prompting guide** — contract before findings,
  planning separated from execution, broad-to-narrow retrieval, source separated from inference,
  retrieved content treated as untrusted, and an explicit stopping rule on every eliciting or
  retrieving stage. The rewrite removed 14 duplicated blocks and 22 contradictions; shared runtime
  facts now have one owner in `guidance/references/EVIDENCE_LEDGER.md` instead of six drifting
  near-copies. The always-loaded set went from 10,240 to 8,894 bytes against an unchanged ceiling —
  most of the saving was content that was wrong rather than merely verbose, including a rule
  recommending a tool that does not exist.

- **`doflow install`/`update` with no `--target` now installs Claude only, not all valid
  targets.** Previously the default expanded to every target `VALID` declared, which meant an
  install with no flag silently wrote configuration into harnesses the user may not even have
  installed. As the target list grows past three, that cost rises with every addition; ask for
  the rest explicitly with `--target claude,codex,gemini,...`. **This is a breaking change** for
  any script or workflow relying on the previous all-targets default.
- Corrected OpenCode's documented global config path from `~/.opencode/` to `~/.config/opencode/`
  across the README and docs — the former was asserted incorrectly for several releases and does
  not match what OpenCode itself reads.
- Regenerated the capability and hook-event matrices in `docs/capability-map.md` from the
  registry (5 columns → 7), and corrected a stale claim in its Codex-detail appendix that
  OpenCode and Pi "have no entry in the registry."

### Fixed

- **`doflow install` aborted with exit 0 having written nothing.** With no stdin the confirmation
  prompt auto-declines, so a script or CI step believed the install had succeeded. All four abort
  sites now exit 1 — a declined prompt is a decision, not a completed run.
- **`parallel-check` reported `parallel_safe: true` over collisions it had found or never looked
  for.** A plan whose tasks were not under a `### Phase` heading parsed to zero tasks and was
  therefore "safe"; separately, the flag ignored group-level collisions, so it could report safe in
  the same object that named the file two groups both write. Since callers are told to branch on
  that field and never on the exit code, either shape authorised concurrent writes to one file. It
  is now `null` when nothing parsed and `false` when either collision set is non-empty.
- **The verification report could not contain a failure.** Captured output was truncated to the
  first 2000 characters, and every runner worth verifying summarises at the end — a red suite
  produced a report holding 2000 characters of passing subtests and no failure trace. The tail is
  kept now, with a marked elision.
- **`--prune` silently accepted a bad value** (`parseInt(val, 10) || 0`, so `--prune notanumber`
  meant "no pruning") and is read only by `install` and `update`, though `--help` advertised it
  generally. It now validates like its neighbour `--days`, and the help says where it applies.
- **`do-paths.sh` kept the branch prefix for any branch outside six known names.** The arm meant to
  strip it matched only a name ending in `/`, which git refuses to create, so it never once ran —
  `task/x` yielded a slug containing a path separator, which nests the feature directory a level
  deeper than every other and is rejected outright by the evidence ledger.
- **`/do-brainstorm` never created the feature directory on the path it normally takes** — the
  `mkdir` sat inside the branch for a slug the user had just invented, so a branch-derived slug
  wrote into a directory that did not exist.
- **`remove --target <one>` reclaimed a shared tree another harness still owned**, leaving the
  others with dangling ledger records and, where a global install existed, a silent fallback to a
  different runtime.
- **`requirement-template.md` spelled the clarification marker inside its own text for the
  zero-questions case**, so a correct artifact matched the check that forbids the marker.

- `doflow status --json` silently omitted Copilot, OpenCode, and Pi from its output; every
  harness now reports.
- `doflow remove --target opencode` left a stale `"instructions": ["AGENTS.md"]` entry behind in
  `opencode.json` instead of unmerging it.
- `core/registry/lifecycle.yaml`'s four behavioural hook policies (session-context,
  pre-implementation-gate, mcp-tool-guard, stop-check) threw for any harness without an explicit
  mapping — a gap that affected OpenCode and Pi from the commit that first declared them, not
  just the harnesses added here.
- A second, separate adapter registry inside `src/lifecycle-view.js` (used only for planning, not
  for apply/remove) had silently never been extended past Claude/Codex/Gemini, so a fully wired
  new harness would still fail during dry-run planning even after every other wiring point was
  correct.

## [1.0.0-beta.3] - 2026-08-17

Release-candidate for 1.0.0. No functional change to the installer or the projected config from
`1.0.0-beta.2`; this closes the distribution and packaging gaps found in the v1 release review, so
that the eventual `1.0.0` tag is a version bump over a validated artifact rather than the first
time any of this is exercised. Ships as a prerelease on npm — `1.0.0` follows once the published
package and the tag pipeline are confirmed working end to end.

### Added

- **`LICENSE`** — the MIT terms `package.json` has always declared now ship as a file, so the
  license is verifiable from the repository and the tarball rather than only asserted in metadata.
- **npm publish metadata** — `repository`, `homepage`, `bugs`, `author`, `keywords`, and
  `publishConfig.access`, so `npm bugs`, the package page, and provenance attestation all resolve.
- **`.npmignore`** — npm stops consulting `.gitignore` once `files` is set, so backup and editor
  artifacts inside the whitelisted `bin/`, `src/`, and `core/` trees were shipping in the tarball.
- **`test/guards/package.test.js` (G7)** — asserts the published trees stay free of `*.bak`,
  editor, and bytecode artifacts, and that publish metadata and the `LICENSE` file are present.
- **`.github/workflows/release.yml`** — a `v*` tag now runs the full cross-OS suite and publishes
  a GitHub Release, so no tag can be cut from a commit that never passed CI.

### Changed

- Published under the scoped name **`@khoavu882/doflow`**; the unscoped `doflow` name on the public
  registry belongs to an unrelated package. Install is `npx @khoavu882/doflow install -g`. Beta
  builds publish to the `beta` dist-tag, so reaching this one is `npx @khoavu882/doflow@beta`;
  `latest` stays empty until `1.0.0`.
- Cross-OS CI now also exercises **Node 18**, the floor declared in `engines`, alongside Node 20.

### Fixed

- **Upgrade path from pre-consolidation installs**, broken in two places by the same root cause — a
  lifecycle plan computed from the current registry meeting state written by an older one. Both
  affected every installation predating `1.0.0-beta.2`:
    - `install` and `update` aborted with `Unknown registry MCP server(s): …` when the saved
      selection named a server the registry had since retired (`chrome-devtools`, `playwright`).
      The persisted selection is now reconciled against the current catalog and the drop reported;
      an explicit `--mcp` naming an unknown server stays a hard error, since that is a typo.
    - `remove` aborted with `Lifecycle verification failed; ledger was not updated`, leaving the
      configuration half-stripped, because the verifier looked for the 5 consolidated agent
      archetypes and flagged as `missing` the 4 that install had never created on that machine. A
      resource the ledger has no claim on is now an expected absence; one it does claim still fails.
- Removed a stale `bin/doflow.js.bak` (a pre-refactor copy importing the deleted
  `src/adapter-wiring` module) and a redundant `core/registry/harnesses.yaml.bak` — together 47 kB
  of dead weight in the `1.0.0-beta.2` tarball.
- Corrected the `1.0.0-beta.2` note that cited `bench/evals/run_50_loop.py`; those benchmark files
  were removed and the evaluation entrypoint is
  `core/shared/scripts/doflow/evaluation/benchmark_runner.py`.
- README no longer describes DoFlow as targeting three harnesses while its own support table lists
  five, and no longer names `security`/`root-cause` agents that the 5-archetype consolidation
  replaced.

## [1.0.0-beta.2] - 2026-08-14
### Added

- **Consolidated 12-Skill Taxonomy**: Consolidated 28 skills into 12 high-cohesion skills (`do`, `do-flow`, `do-brainstorm`, `do-design`, `do-plan`, `do-execute-plan`, `do-test`, `do-code-review`, `do-git`, `do-constitution`, `do-diagnose`, `do-document`) using 3-tier Progressive Disclosure with modular `references/` directories.
- **Consolidated 5-Specialist Archetypes**: Streamlined 14 micro-agents into 5 core archetypes (`spec-analyst`, `system-architect`, `core-implementer`, `quality-guardian`, `research-writer`), yielding a 90% reduction in agent spec token footprint.
- **AI Engineering Control Plane**: Decoupled control plane providing vendor-neutral evidence ledger, claim provenance, and multi-tier verification sandboxes with native parity across Claude Code, OpenAI Codex, Google Antigravity / Gemini CLI, OpenCode, and Pi Coding Agent.
- **Portable Relative References**: Eliminated all machine-specific absolute file links across all skill definitions and references.
- ~~**Trigger Benchmark & Evaluation Suite**: Added a 50-epoch stress-testing benchmark verifying 100% trigger accuracy and zero collisions across all 12 skills.~~ **Retracted — this measured nothing.** The originally-cited `bench/evals/run_50_loop.py` was removed, and the replacement entrypoint named in 1.0.0-beta.3, `core/shared/scripts/doflow/evaluation/benchmark_runner.py`, returned two hard-coded result dictionaries and printed them under a "Benchmark Results" heading. No epochs ran, no trigger accuracy was measured, and no collision check existed; the "100%" and "zero" figures were literals in the source, and the skill count was 12 when 13 ship. Independently confirmed twice while porting the runtime (feature 008). A real harness now lives in `bench/` — see `bench/README.md` — with per-skill triggering and behavioural cases; it reports what it actually measured and is deliberately excluded from `npm test` because it makes paid model calls.

### Changed

- Reduced per-turn system prompt token tax by **68%** (from ~967 tokens to ~312 tokens).
- Updated all documentation in `docs/*`, guards in `test/guards/`, and test fixtures across the full test suite (348/348 tests green).

## [1.0.0-beta.1] - 2026-08-14
### Added

- **Evidence Ledger & Claims Model**: Runtime state tracking for hypothesis classification, supporting/contradicting evidence provenance, and task readiness contracts.
- **Cross-Harness Parity Compiler**: Deterministic single-source projection compiler projecting canonical guidance into `CLAUDE.md`, `GEMINI.md`, and `AGENTS.md`.

## [0.18.0] - 2026-08-14
### Added

- **Grouped implementer dispatch by phase and owner:** `/subagent-driven` now forms dispatch groups `(phase, owner)` via `do-parallel-check.sh`, reducing agent startup costs and prompt reloading overhead by executing same-owner tasks sequentially per subagent (FR-001, FR-002, FR-003, FR-004, FR-006).
- **New `--group` and `--no-group` flags and `--group` mode for deterministic helpers:** `do-exec-paths.sh` and `do-task-brief.sh` support `--group=<phase>:<owner> --tasks=<csv>` for composing single group briefs with shared preambles and ordered task blocks, while `--no-group` restores per-task fan-out (FR-007, FR-008).
- **New lifecycle intents for `/do-git`:** `start`, `save`, `sync`, `ship`, `release`, `hotfix`, `backport`, and `status` — cycle-aware git operations via deterministic helper scripts (FR-001, FR-010).
- **`do-git-state.sh`:** New deterministic helper with modes for branch classification (`--state`), version bump proposals (`--next-version`), propagation targets (`--propagation-targets`), repository fingerprinting (`--fingerprint`), and branch-name construction (`--branch-name`) (FR-002, FR-003, FR-004, FR-005).
- **Policy-based branching:** Deterministic resolver reports `branch_class` field with values: `feature`, `fix`, `release`, `hotfix`, `trunk`, or `other`. Release and hotfix branches now correctly yield `null` feature slugs (FR-006).

### Changed

- **Implementer dispatch grouped by default:** `/subagent-driven` dispatches one implementer per `(phase, owner)` group with run-start reporting of task-to-dispatch mapping; single-task brief and path contracts remain byte-identical (FR-005, FR-009, FR-010).
- `/do-brainstorm` delegates branch name construction to `/do-git --branch-name`; observable behavior preserved (same name for same slug, non-git root skips branch creation) (FR-002).

## [0.16.1] - 2026-08-03

### Fixed

- **`do-execute-plan`'s frontmatter description named the wrong orchestrator.** It read "pm-agent
  orchestration over named specialists," but the actual Behavioral Flow and Boundaries section
  have always delegated task execution to `/subagent-driven` — `pm-agent` never appears in the
  file's body. Corrected to name `/subagent-driven`.
- **`do-execute-plan` and `subagent-driven` each ran the same write-set precheck for the same
  phase before dispatch.** `do-execute-plan` step 7 called `do-parallel-check.sh --phase=<X>`
  immediately before delegating to `/subagent-driven`, which runs the identical check again in
  its own step 3 before fan-out — same script, same phase, same answer, twice. Removed the
  redundant precheck from `do-execute-plan`; `/subagent-driven` remains the sole enforcement
  point.
- **`do-execute-plan` re-derived `DOFLOW_CONFIG_DIR` via a ~10-line directory walk at two separate
  points in the same flow.** Steps 1 and 2 each contained a near-identical resolver block.
  Consolidated to one resolution in step 1, reused by every later script call in the file.
- **`confidence-check` asserted fabricated precision/recall/ROI figures** ("Precision: 1.000,"
  "8/8 test cases passed," "100% precision and recall in production testing") with no benchmark
  harness anywhere in this repo to back them — a direct violation of this project's own
  Professional Honesty rule. Replaced with an honest statement that no such harness exists.
- **`do-troubleshoot` restated the "never skip/disable tests" rule inline at two points** instead
  of citing `RULE_01_SAFETY.md`, the single source of truth `do-test` already cites for the same
  constraint. Consolidated to a citation; the enforced rule is unchanged.
- **`do-review-package.sh` could silently produce an empty review package.** A commit range whose
  `--base`/`--head` both resolve to real git objects but span zero commits — e.g. from a single
  mistyped character in a base SHA that still happens to name some other real commit — wrote a
  syntactically valid but semantically empty package file instead of failing. A reviewer
  dispatched against it would see nothing and could report false "no changes, all clear." The
  script now exits 2 with an `empty-range` error and writes no file when the resolved range has
  zero commits. Added regression coverage for the new guard in `test/doflow-chain-test.sh`.

## [0.16.0] - 2026-08-03

### Removed

- **`--type feature` removed from `/do-document`.** Use `--type impl` instead — generates a narrative implementation summary (what was built, key decisions, deviations, changed surfaces) rather than the removed type's flow diagrams.

### Changed

- **`subagent-driven` reviews a phase as a unit, not each task in isolation.** Implementer dispatch is still per-task, but review now waits until every task in a phase reports done, then one reviewer covers the phase's whole diff — catching inconsistencies between parallel tasks in the same phase that per-task review structurally couldn't see. `do-execute-plan`, `task-reviewer-prompt.md`, and `re-review-prompt.md` updated to match.

## [0.15.0] - 2026-08-02

### Added

- **External-tool lifecycle management for RTK and Graphify.** `doflow tools` now inspects,
  installs, updates, or uninstalls the supported tools through evidence-backed registry contracts.
  Every external lifecycle command is displayed and confirmed individually; failures preserve
  independent processing and return a non-zero process result. Graphify uses an existing `uv`
  prerequisite, which DoFlow explains but never installs automatically.

## [0.14.0] - 2026-08-02

### Fixed

- **The dangerous-command guard (`pre-bash-guard.sh`) silently failed open on stock macOS.**
  `blocked-patterns.conf` and `mcp-tool-guard.sh`/`stop-check.sh`'s pattern matching used PCRE
  syntax (`(?:...)`, `\s`, and one true negative lookahead for `git push --force`) that BSD `grep`
  (macOS's default, non-interactive) cannot run — the guard's own PCRE-availability preflight
  detected this and printed a warning, then allowed every command through unfiltered, including
  `wget url | bash`, `chmod -R 777`, and `rm -rf $HOME`. All patterns are now POSIX ERE, portable
  across GNU grep (Linux, Windows Git Bash) and BSD grep (macOS) with no capability gap. A related
  scoping bug in the force-push guard's negative-lookahead workaround (an unrelated
  `--force-with-lease` occurring anywhere else in the command string disabled the block entirely)
  was found and closed in the same pass.
- **Session-log trimming and git-context hooks silently broke on macOS.** `realpath -e`, `flock`,
  and bare `timeout` are all GNU-only or Linux-only; on stock macOS the first silently degraded to
  an uncanonicalized path, the second is absent entirely (disabling `session-end.sh`'s log-trim
  block permanently), and the third simply doesn't exist without Homebrew coreutils. Replaced with
  portable equivalents (`cd -P`-based canonicalization, `mkdir`-based locking with stale-lock
  recovery, a GNU-verified `timeout`/`gtimeout` cascade with graceful no-budget fallback) across
  all three harnesses' `lib.sh`.
- Four additional pre-existing portability bugs found while validating the new CI workflow
  locally: `do-paths.sh` aborting under bash 3.2 on an empty candidate-slug array, a `jq` compile
  error in `do-parallel-check.sh` (OS-independent — this one broke every platform), a BSD-awk
  rejection of a multi-line `-v` assignment in `sync-context.sh`, and a BSD-`mktemp` template
  incompatibility in `test/verify-hooks.sh`.
- `test/guards/consumers.test.js` didn't recognize a skill's own `references/` subdirectory as a
  valid resource location, only the shared guidance tree — any skill-scoped reference file always
  reported as a dangling consumer reference regardless of whether it existed.

### Added

- **Windows support (Git Bash/MSYS2) for the bash script/hook layer.** `core/shared/scripts/doflow/bash/*` and every harness's hook tree now run correctly on Linux, macOS, and Windows Git Bash — no GNU-only flags, no bash-4-only syntax (stock macOS ships bash 3.2). WSL works via the existing Linux path with no special-casing needed.
- **`hasBashCapableShell()` preflight** in the lifecycle layer: `doflow install`/`update` now fails loudly with an actionable message ("install Git Bash for Windows, or run inside WSL") before writing hook-bearing changes for a harness, rather than installing hooks that would error silently at runtime on a bash-less machine. Exempt on removal, since uninstalling hook files doesn't require running them.
- **Cross-OS CI matrix** (`.github/workflows/cross-os-tests.yml`): runs `npm test` and the three shell-layer suites on `ubuntu-latest`, `macos-latest`, and `windows-latest` on every PR.

## [0.13.0] - 2026-07-30

### Fixed

- **A project-scoped Gemini install loaded none of the shared guidance.** The pointer source carries
  one hardcoded `../`, and the adapter copied it verbatim — but Gemini reads a project-level
  `GEMINI.md` from the workspace *root*, so the import resolved one level above the install at a path
  that does not exist. `PRINCIPLES.md`, `FLAGS.md`, `MCP_INDEX.md` and all four `RULE_0*` files
  silently never loaded, while the install reported success because the file was written correctly
  and only its content aimed at nothing. The prefix depends on **scope**, not harness — Gemini's
  instruction file is one level deep globally and zero deep in a project — so no static pointer can
  satisfy both; it is now computed at render time from `guidance.context-layer`'s `nativeDir`. Claude
  is deliberately untouched: its instruction file is always one level deep in both scopes, so `../`
  is always correct there.

### Added

- **`subagent-driven` skill** — the task-execution engine `do-execute-plan` now delegates its
  per-task loop to: one fresh subagent per task, a review returning **both** a spec-compliance and a
  code-quality verdict, and a bounded three-round fix loop (rounds 1–2 resume the implementer that
  holds the context, round 3 escalates a tier) with a circuit breaker that forces an explicit
  recorded ruling on every finding still open at the cap. Previously a task was checked off on its
  tests alone, so a task that passed its tests while missing a traced requirement was not caught
  until the end-of-chain review. Prompt bodies live in three bundled templates
  (`implementer-prompt.md`, `task-reviewer-prompt.md`, `re-review-prompt.md`) rather than inflating
  the skill file. Carries `disable-model-invocation: true`: it is a dispatch loop, and one supported
  harness blocks a subagent from dispatching further subagents outright.
- **Four deterministic helpers** under `scripts/doflow/bash/`, all `--json` like the existing
  resolver: `do-exec-paths.sh` (the single source of truth for a task's brief/report/workspace paths),
  `do-task-brief.sh` (composes a brief from plan/requirement/design — a DoFlow task is one checklist
  line, so a brief is composed rather than extracted, and `requirement.md`'s NFR section supplies the
  global-constraints block), `do-review-package.sh` (commit list + stat + diff to a file named per
  range, so a re-review never re-reads the diff the first review saw), and `do-parallel-check.sh`.
- **`references/MODEL_SELECTION.md`** — one home for tier-selection policy, loaded on demand by both
  dispatch surfaces so the tiers cannot drift between them. Tiers are named by capability, never by
  vendor model name, because rosters differ per harness and turn over faster than shipped guidance.
- **`--sync` and `--review`/`--no-review` on `do-execute-plan`** — `--sync` runs every selected task
  serially regardless of `[P]` and reports that fan-out was suppressed. The review flags resolve a
  tri-state defaulting to *auto*: on for `--all`, off for `--next`/`--phase`.
- **Write-set disjointness precheck** — `[P]` asserted at plan time that a task's `files:` set did not
  overlap its phase siblings', and nothing verified it; two agents dispatched onto one file lose an
  edit silently. `do-parallel-check.sh` turns the claim into a check, and a sequential sibling
  writing the same file is correctly not flagged, since it never runs alongside one.
- **Task Ledger and Findings sections in `state-template.md`** — per-task commit range, rounds used
  and review outcome, plus a home for parked rulings and deferred minors so no finding is discarded
  silently. The `Plan:` field is now documented as the record's identity: a record naming a different
  plan belongs to another run.

### Changed

- **Gemini now receives the helper-script and template trees.** Both capabilities were declared
  `unavailable` against a generic docs root, so no Gemini install got them — while every chain skill
  resolves its paths through `do-paths.sh`. Gemini CLI documents an executable `scripts/` directory
  in its own skill layout and a shell-execution tool to run it; the declarations now carry those
  specific pages as evidence. Verified end to end against Gemini CLI 0.50.0: a real install lands
  every helper and template, and an installed helper executes from its installed location. This is
  the same class of error as the Gemini `hooks` entry corrected in v0.8.0, and `test/guards/registry.test.js`
  (G5) is what would have caught a half-applied change — `validateRegistry` also refuses to render an
  unavailable capability, so the projection and the declaration cannot move independently.
- **`do-plan` now marks `[P]` by default** wherever a task's `files:` set is disjoint from its phase
  siblings', making an unmarked task the exception that owes a reason. The marker's syntax and
  meaning are unchanged — unmarked still means sequential. Inverting it was rejected deliberately:
  every deliberately unmarked task in an existing plan would have been reinterpreted as
  parallel-safe, which fails unsafe.
- **`parallel-agents` hardened**, additively — the mechanic that actually produces concurrency
  (dispatches issued together in one response run in parallel; one per response runs sequentially),
  why isolation cuts both ways, a worked exemplar dispatch, anti-pattern pairs, a pointer to the
  model-selection policy, and a spot-check rule for correlated errors: agents given similar prompts
  fail in similar ways, so N agreeing summaries are not evidence.

## [0.12.0] - 2026-07-30

### Changed

- **`code_quality_checker.py` now emits working-directory-relative paths** in its `--json` output
  (`file` and `directory`), instead of the absolute path it resolved internally. Input is still
  resolved so filesystem checks stay unambiguous; only the emitted value changed. This removes the
  root cause behind v0.11.1 rather than working around it: fixtures no longer need normalizing
  before comparison, so a newly added fixture cannot silently reintroduce the bug. It also makes
  the tool's output consistent with `pr_analyzer.py`, which already emits git-relative paths —
  `review_report_generator.py` merges findings from both into one report, and until now the same
  file could appear under two different path forms and never be grouped.
  Implemented with `os.path.relpath` rather than `Path.relative_to`, which raises for a target
  outside the working directory — a supported input here.

### Added

- **`test/code-review-fixtures.sh`** — runs all six analyzer fixtures and fails on drift. The guard
  existed only as a command in `SKILL.md` that someone had to remember, which is how it stayed
  broken unnoticed. Invoked by path like `verify-hooks.sh` and `doflow-chain-test.sh`, since
  `npm test` is `node --test` and discovers only `test/*.test.js`. Skips with exit 0 when `python3`
  is unavailable — this repo has no Python dependency, so a missing interpreter is not a failure —
  and also skips rather than reporting success when it finds no fixture pairs at all.

## [0.11.1] - 2026-07-30

### Fixed

- **`do-code-review`'s regression fixtures could never pass.** The analyzer resolves its input to
  an absolute path, so the committed `expected_outputs/*.json` pinned `file` to the machine that
  generated them — a path under `/home/user/claude-skills/…`. The documented `diff` therefore
  reported drift on every checkout except that one, which makes a guard worse than useless: it
  fails constantly, so it stops being read. The fixtures now store the repo-relative `assets/…`
  path and the documented command normalizes the live output to match, with a loop for checking
  all six at once. The analyzer itself is untouched — its `--json` shape is unchanged, and every
  field other than `file` already matched.
- **Private references removed from shipped content.** The six fixtures above carried another
  contributor's home directory, and `do-document`'s feature-flow template linked a private
  Confluence page. Both shipped verbatim into every install, where an absolute path is
  meaningless and an internal link is unreachable.

## [0.11.0] - 2026-07-29

### Added

- **`has_constitution_local` in the resolver's JSON.** `do-paths.sh` reported the tier-2
  constitution's *intended* path but never whether the file existed — unlike `requirement`,
  `design`, and `plan`, which each carry a `has_*` flag. Every consumer therefore had to
  re-implement its own existence check, contradicting the standing "no filesystem math in prompts"
  rule. The flag is computed at repo scope (a constitution exists or does not regardless of whether
  a feature is active) and outside the `--paths-only` skip, and `constitution_local` is still
  emitted when the file is absent, because that is exactly when `do-constitution` needs the path in
  order to create it. Purely additive: consumers that ignore the field are unaffected.
- **Six chain-suite assertions covering tier-2 resolution**, which previously had none while tier-1
  had three. Two of them exist specifically to catch mis-placement — a flag computed inside the
  feature-scoped block, or behind the `--paths-only` skip, passes a naive present/absent test — and
  each is paired with a precondition assertion proving it tests what it claims.

- **Artifact authoring convention** — `guidance/references/ARTIFACT_FORMAT.md`, a new on-demand
  reference defining how chain artifacts are structured: an index table above full `**Detail**` for
  every enumerated section, a closed `Live` / `Superseded → <ref>` status vocabulary, a History
  section that keeps superseded prose out of the live body, and the diagram rules for the scope
  boundary and C4 levels. Loaded only when a chain skill pulls it in, so it costs nothing at
  session start.
- **`scripts/doflow/bash/validate-artifacts.sh`** — advisory consistency checker for chain
  artifacts. Verifies index/detail parity in both directions, the status vocabulary, that
  ID-shaped supersede targets resolve, that superseded items have a History entry, and that
  `plan.md`'s phase rollup counts match its task checklist. Accepts `[--json] [--slug=<slug>]
  [<path>...]`; exits `0` clean, `1` on findings, `0` with a printed note when it cannot determine
  what to check. **No hook consumes it** — the framework's single hard gate is unchanged, and
  findings never halt the chain or get repaired automatically.

### Changed


- **The two-tier constitution is now described as what it is.** The documentation said
  `do-paths.sh` "resolved (base ⊕ local)" and that `/do-plan`'s Constitution Check "enforced" it.
  Neither was true: the resolver locates paths and never opens either file, nothing detects a
  conflict between the tiers, nothing validates the "tier-2 may not weaken P1" rule, and the Check
  is advisory — its verdict is recorded in `plan.md` §2 and blocks nothing. The overlay is
  performed by the chain skill reading both files, which is a legitimate design under DoFlow's
  deterministic/generative split; describing it in mechanism language was the problem.
  `DOFLOW_CHAIN.md` now carries a canonical table naming each step *computed*, *convention*, or
  *advisory*, and the other five locations point at it rather than restating it. This changes no
  behaviour — only what the documentation claims about it.

- **Chain templates restructured** for scannability. `requirement-template.md`, `design-template.md`
  and `plan-template.md` now open each enumerated section with an index table above the full
  detail, and each gains a `History` section. `requirement-template.md` adds a scope-boundary
  diagram; `plan-template.md` adds a `### Task Summary` phase rollup. Existing normative content was
  relocated, not condensed — the index is navigation, never a substitute for the detail.
- **`design-template.md` no longer uses the `C4Context` / `C4Container` diagram types.** C4 is kept
  as the conceptual zoom model, but every level now renders as a Mermaid `flowchart` with
  `subgraph` boundaries. The C4 types are experimental: they offer no direction control, route
  relationship labels into arrowheads, and render inconsistently across viewers. A conditional
  `C3: Component` level is added, required only when a feature touches 3+ components within one
  container.
- **`do-brainstorm`, `do-design` and `do-plan`** now read `ARTIFACT_FORMAT.md` before filling their
  template, and run `validate-artifacts.sh` after writing, surfacing any findings verbatim.

## [0.10.1] - 2026-07-29

### Fixed

- **A relocated asset's file at its old location leaked forever instead of being removed.**
  Found immediately after v0.10.0 shipped a real `nativeDir` change (`scripts.doflow`/
  `templates.doflow` moving to a shared `.doflow/` destination): `copy-tree.js`'s removal logic
  matched old-vs-new purely by `relPath`, so a relocated file's `relPath` being "still present"
  (just under a different `destDir` now) suppressed removal of the stale copy at its old location
  entirely — and separately, even a direct removal call recomputed the target from the *current*
  `destDir` instead of the file's actual recorded location, so it would have looked in the wrong
  place regardless. `planTree()` now tracks each previously-owned file's own recorded `target` and
  only treats it as "still needed here" when that target matches the current install's destination;
  otherwise it creates the new copy and removes the old one. The next `doflow update` on any
  project that installed v0.10.0's `scripts.doflow`/`templates.doflow` move will clean up the
  orphaned per-harness copies this introduced.

## [0.10.0] - 2026-07-29

### Changed

- **`scripts.doflow` and `templates.doflow` now project to a single shared `.doflow/scripts` /
  `.doflow/templates` destination** (claude + codex), instead of a separate copy per harness —
  the same mechanism `guidance.context-layer` already used. A project with DoFlow installed
  asymmetrically across harnesses (e.g. Claude project-scoped, Codex global) could have a skill's
  RESOLVER bootstrap silently pick up the wrong harness's `do-paths.sh`/`do-prereqs.sh`/
  `sync-context.sh` copy; with one shared location there's nothing to drift. The RESOLVER bootstrap
  in every skill that resolves DoFlow's own tooling (`do-flow`, `do-design`, `do-plan`,
  `do-execute-plan`, `do-brainstorm`, `do-constitution`) now does a single `.doflow`-relative
  upward walk instead of a three-branch harness/scope fallback; `do-paths.sh`'s own
  `constitution_base` search was updated to match its new install depth. Gemini was evaluated for
  the same move but is not included — `core/registry/harnesses.yaml` declares its `scripts`/
  `templates` capabilities `"unavailable"`.

## [0.9.2] - 2026-07-28

### Fixed

- **A single-target install could wedge its sibling harnesses.** `guidance.context-layer` projects
  one destination for all three harnesses, but ownership is recorded per harness, so a sibling's
  install legitimately rewrites bytes that another harness's ledger row still describes. The
  known-good check consulted that row first, making the situation indistinguishable from a hand
  edit and refusing the whole install with "was modified outside DoFlow". Recovery required
  installing every target or a clean reinstall.

  The check now treats "matches the source we are about to write" as untampered regardless of who
  wrote it, consulting the recorded fingerprint only as a fallback. This adds no new notion of
  safety — the same rule already applied whenever no ledger row existed; a present-but-stale row
  was simply preempting it. Genuine tampering, matching neither source nor ledger, is still
  refused.

  Reproducing it needs all three conditions: a prior multi-target install, then a source change,
  then a single-target install. A first install on a fresh machine was never affected.
- `DOFLOW_CORE.md` is now a pure import manifest. The trailing comment explaining why a resource
  inventory would be inert was itself commentary the file did not need to carry into every
  session.

## [0.9.1] - 2026-07-28

### Changed

- **`MCP_INDEX.md` imports each selected server's doc instead of naming it in prose.** The old
  `on use, read mcp/X.md first` line was prose describing a trigger, and nothing evaluates prose —
  the same shape this guidance layer removed from its behavioral modes in 0.9.0. A mode could bind
  to the skill that reads it at no context cost; a server doc has no per-server skill to bind to,
  so the choice was an import that loads or a sentence that hopes. Only selected servers are
  imported, so a one-server install pays for one doc and a zero-server install still writes no
  file. The file regenerates on install; no migration step.

### Fixed

- **The generated MCP index could never be updated on its own.** It is not a tracked resource, so
  it never appears in the change plan, and the CLI skipped the lifecycle — which owns the only
  call that writes it — whenever nothing else had changed. The index was rewritten only as a side
  effect of some unrelated asset changing, so an install could report success against a stale
  file. Changing the renderer, a server's `doc`/`shortFlag`, or the resolved selection silently
  did nothing on an otherwise-current tree.
- **Both `MCP_INDEX` anchor guards would have gone silently vacuous.** They parsed the rendered
  `on use, read X first` line; after the format change their parsers matched nothing, making every
  assertion below the parse trivially true — the same defect class those guards exist to prevent.
  Each now pins the number of emitted imports against the number of selected servers, so a format
  change fails loudly instead of disabling the check.

## [0.9.0] - 2026-07-28

**Upgrading.** Eleven documented flags are gone. None had a working implementation — each restated
a mechanism that already takes effect — so nothing you were relying on stops working, but the
names are no longer recognized. Reasoning depth is `effort` (skill/agent frontmatter, or a session
setting); parallel execution is the default stated in `rules/RULE_02_WORKFLOW.md`; a behavioral
mode loads through the skill that reads it, not through a flag.

### Removed

- **`--think`, `--think-hard`, `--ultrathink`** — superseded by `effort`, which every skill and
  agent spec declares and every harness honours. A flag could only ask for depth; `effort` sets it.
- **`--delegate` and `--parallel`** — both asked for behavior already mandated as the default.
  `--parallel` additionally appeared in two skills' `argument-hint` while appearing zero times in
  either Behavioral Flow: an advertised argument neither skill acted on.
- **`--brainstorm`, `--introspect`, `--task-manage`**, and the mode files' own "Manual flag" lines
  including an undocumented `--bs` alias — a mode's trigger is the skill that reads it, and a
  skill's `description:` is the only trigger all three harnesses evaluate.
- **`--research` and `--introspection`** — referenced in mode files, documented nowhere, wired to
  nothing.

`FLAGS.md` drops from 28 flags to 3 (`--iterations`, `--focus`, `--validate`), each naming the
skill that consumes it.

### Added

- **G4 reverse direction**: a flag referenced anywhere in the guidance tree must be documented in
  `FLAGS.md`. The forward check cannot see a reference left behind by a removal; adding the reverse
  one immediately found four such references that had survived a green suite.

### Fixed

- **G2 did not catch the defect its own design credited it with.** The design named v0.8.0's
  `MCP_INDEX` anchor bug as G2's purpose, but the implementation excluded `MCP_INDEX.md` and
  delegated elsewhere — reintroducing that defect produced zero failures from G2. It now renders
  the index and resolves each emitted path from the index's own location, catching all three
  mutations of the anchor where it previously caught none.

## [0.8.0] - 2026-07-28

**Upgrading.** This release changes the installed output shape, so an existing install needs a
clean reinstall rather than an update on top: run `doflow remove`, delete any `rules/`, `modes/`,
`mcp/`, or `references/` directories it leaves behind under `.claude/`/`.codex/`/`.agents/`, then
`doflow install`. If a previous `0.8.0` prerelease left a `.doflow/guidance/docs/` directory,
delete that too. First-time global installs on an already-configured machine now work — earlier
builds refused when `~/.claude/settings.json` already existed, which aborted the whole run.
Flags removed in this release (`--uc`, `--all-mcp`, `--safe-mode`, and 11 others) will simply not
be recognized; none had a working implementation.

### Added

- **Gemini CLI hooks.** `src/gemini-hooks.js` plans/deploys a `hooks` key merged into
  `.gemini/settings.json` (never a full-file replace — pre-existing keys like `mcpServers`/`ui`
  are preserved through both install and remove), with scripts ported to
  `core/harnesses/gemini/hooks/` and mapped onto Gemini's real event vocabulary (`SessionStart`,
  `SessionEnd`, `BeforeTool`, `AfterTool`, `PreCompress`). `UserPromptSubmit`, `Stop`, and the
  subagent events have no correct Gemini equivalent and are intentionally left unmapped rather
  than approximated.
- **Codex `PostToolUse`/`PreCompact` hooks**, closing a gap where Claude's `post-edit-lint.sh` and
  `pre-compact.sh` guardrails had no Codex counterpart. Codex's `apply_patch` reports edited files
  via a raw patch string, not a `file_path` field, and its `PreCompact` output must be JSON, not
  Claude's plain string — both scripts are adapted for Codex's actual contract, not copy-pasted.

- **Context-layer reachability guards** (`test/guards/`). Five families assert that a declaration
  connects to something real: recognized frontmatter fields (G1), resolvable paths (G2), a load
  point for every lazy resource (G3), a consumer for every documented flag (G4), and a registry
  that matches the code that ships (G5). Each was landed failing against the then-current tree and
  observed red before the content fix, because the defect class they exist to catch is an
  assertion that cannot fail.
- **`core/registry/contracts.yaml`** — a fifth registry file declaring what each harness *accepts*
  (legal skill/agent frontmatter fields, legal hook event names), kept separate from
  `harnesses.yaml`'s what-DoFlow-*supports*. Nesting them would make G5 validate the registry
  against itself. Claude's lists are verified against current documentation; Codex's and Gemini's
  are marked `lower-bound` — what DoFlow actually wires — rather than claiming coverage that was
  not independently checked.
- **Failure and permission hook paths on Claude**, each with its own handler.
  `post-tool-failure.sh` records a failed tool call — the one outcome nothing else logged — and
  deliberately does *not* reuse `post-edit-lint.sh`, which queues a path for end-of-turn linting
  and on a failed edit would queue a file that was never written. `permission-audit.sh` records
  refusals so the trail is no longer allow-only, and stays out of the subagent audit log, whose
  `agent_type`/`agent_id` a permission decision does not carry. Both degrade to a thinner record
  when optional payload fields are absent, and are no-ops without a session id.
- **Per-event hook support** (`capabilities.hooks.events`, optional and additive). A gap is now
  recorded with the reason no equivalent exists instead of being omitted, which was
  indistinguishable from an oversight. `docs/capability-map.md` publishes the resulting matrix.

### Fixed

- `README.md`/`docs/overview.md`/`docs/setup.md` claimed Codex had no file-based hook installer
  support; it already did (`src/codex-hooks.js` predates this release). All three now match
  verified installer behavior for both Codex and Gemini.
- `lifecycle-view.js`'s hook-trust status line hardcoded "(review required in Codex)" regardless
  of which harness produced it.
- **Per-install MCP short-flag index restored.** The guidance layer had no way to tell an agent
  which MCP servers a given install actually selected — a capability that existed before the
  `.doflow/guidance/` unification and silently disappeared with it. `core/registry/mcp.yaml`
  entries now carry `shortFlag`/`doc` fields; `applyLifecycle` renders and writes
  `.doflow/guidance/MCP_INDEX.md` from the resolved selection on every `install`/`update`
  (and removes it when the selection is empty or the harness is removed), imported unconditionally
  via a new `@MCP_INDEX.md` line in `DOFLOW_CORE.md`.
- **Every MCP doc pointer in the generated index resolved to a nonexistent file.** `mcp.yaml`'s
  `doc` values (`mcp/MCP_Context7.md`, …) are anchored at the guidance root, but `MCP_INDEX.md` was
  written one level deeper into `docs/`, so each `on use, read …` instruction pointed at
  `guidance/docs/mcp/MCP_*.md` — a path that never existed. The index is now written to the
  guidance root. The unit test that should have caught this only re-asserted its own input string;
  it is replaced by one that resolves each emitted path against the real tree.

- **The registry contradicted its own shipped code.** `gemini.hooks` was declared `unavailable`
  with the verification "do not render hooks" while DoFlow has shipped a Gemini hooks deployer,
  five wired events, and a test file since v0.8.0 — and `docs/capability-map.md` published that
  false status. A test asserted `status === 'unavailable'`, which is why it survived a green suite.
- **Six behavioral modes and one reference file were unreachable.** No skill loaded any of them;
  their only documented triggers were flags, two of which did not exist. A mode's own
  `## Activation Triggers` section is prose *about* a trigger — no harness evaluates it. Each mode
  now binds to its paired skill, and `references/RESEARCH_CONFIG.md` binds to `do-research`.
- **`do-document` instructed the agent to use three templates that do not exist**
  (`references/feature-flow.md`, `api-reference.md`, `user-guide.md`). Every invocation pointed at
  missing files.
- **14 agent specs carried an unrecognized `category:` frontmatter field**, inert on all three
  harnesses. The taxonomy moves into prose, where it costs nothing and claims nothing.

### Changed

- **Breaking (installed output shape): `guidance/docs/` is flattened into the guidance root.**
  `PRINCIPLES.md` and `FLAGS.md` move from `.doflow/guidance/docs/` to `.doflow/guidance/`, and
  `DOFLOW_CORE.md` imports them as `@PRINCIPLES.md`/`@FLAGS.md`. Every path the guidance layer
  depends on — `DOFLOW_CORE.md`'s `@`-imports and `mcp.yaml`'s `doc` values alike — is now anchored
  at a single directory, removing the split anchor that produced the broken MCP doc pointers above.
  It also drops a name collision with this repo's own top-level `docs/` (the MkDocs site).
  A stale `.doflow/guidance/docs/` left by a `0.8.0`-prerelease install is not removed
  automatically; delete it by hand if present.
- `DOFLOW_CORE.md` no longer carries a static "MCP Documentation → `@mcp/`" listing. It enumerated
  all four MCP docs regardless of what was installed, which the per-install `MCP_INDEX.md` now
  supersedes with the servers actually selected.
- **Breaking: shared guidance content is no longer duplicated per harness — it now lives once in
  `.doflow/guidance/` (project scope) or `~/.doflow/guidance/` (global scope), mirroring
  `core/shared/guidance/` byte-for-byte.** Each harness's native entry file (`.claude/CLAUDE.md`,
  Codex's `AGENTS.md`, Gemini's `GEMINI.md`) now carries only a short pointer into that shared
  tree instead of a full copy of the rules/modes/mcp/references content — an `@`-import for Claude
  and Gemini (both resolve `@file` imports natively), a prose read-instruction for Codex (no
  native import-expansion mechanism). The canonical root doc is renamed
  `core/shared/guidance/CLAUDE.md` → `DOFLOW_CORE.md` (harness-neutral, since it's read by all
  three). A new `core/shared/guidance/VERSION` file is the single source for the guidance-content
  layer's own version, independent of this package's version — no more editing `package.json` +
  `core/.claude-plugin/plugin.json` + `core/.codex-plugin/plugin.json` in lockstep for a
  content-only change. `.doflow/state/ledger.json` gains a `guidanceVersion` field recording which
  layer version is installed. **Existing installs need a clean reinstall, not just `doflow
  update`/`install` on top of what's there**: retiring the old per-harness `guidance.rules`/
  `modes.doflow`/`claude.mcp-docs`/`references.doflow`/`guidance.docs` asset ids means neither
  `install`, `update`, nor `remove` will delete the `rules/`, `modes/`, `mcp/`, `references/`
  directories those ids used to own — removing an asset id that no longer exists in the registry
  isn't yet an automatic lifecycle capability. Run `doflow remove` and delete any of those four
  directories it leaves behind under `.claude/`/`.codex/`/`.agents/`, then `doflow install`, to
  reach a clean state.

- **Breaking: 14 of 28 flags removed from `FLAGS.md`.** `--orchestrate`, `--token-efficient`,
  `--all-mcp`, `--no-mcp`, `--concurrency`, `--loop`, `--safe-mode`, `--scope`, the long aliases
  `--context7`/`--sequential`/`--playwright`/`--devtools`, and `--uc`/`--ultracompressed` routed to
  nothing. The four MCP short flags also leave: they are generated per install into `MCP_INDEX.md`
  from the servers actually selected, so `FLAGS.md` no longer names a server you may not have.
  The always-loaded guidance surface drops from 14,477 to 11,971 bytes — paid on every session, on
  every harness.
- **Breaking: `MODE_Token_Efficiency.md` and the `token-efficiency` skill are removed**, taking
  `--uc`/`--ultracompressed` with them. **Migration:** there is no in-framework replacement. The
  guidance instructed the model to compress what it *emits*; if you want output filtering, install
  a tool that does it. DoFlow ships no runtime dependency and does not assume one. Skill count
  drops 28 → 27.
- **Breaking: four read-only skills now enforce their own documented boundaries** via
  `disallowed-tools` (`do-estimate`, `do-select-tool`, `do-explain`, `do-analyze`). Only skills
  whose Boundaries state an *unconditional* no-edit are scoped; skills that say "in auto mode"
  keep the explicit-request escape their documentation promises, deliberately unscoped.
- `DOFLOW_CORE.md` no longer carries a commented resource inventory. It read like a load mechanism
  but nothing evaluated it, so every file it named went unloaded for as long as it existed.

## [0.7.1] - 2026-07-25

### Fixed

- **`templates/doflow/contract-doc-template.md` leaked its own pre-install source path.** It
  referenced `core/shared/skills/do-execute-plan/contracts.md` (a do-flow-repo-only path) instead
  of the installed, harness-relative `skills/do-execute-plan/contracts.md` — every fresh install of
  this template carried a broken reference. Same leak class as the one fixed once before in 0.3.0;
  swept the rest of `core/shared/` and `core/harnesses/` and found no further instances.

## [0.7.0] - 2026-07-25

### Added

- **Multi-harness registry architecture.** `core/registry/{harnesses,assets,mcp,lifecycle}.yaml`
  declares capabilities, shared assets, the neutral MCP catalog, and logical hook policies for
  Claude, Codex, and Gemini CLI. `src/registry/`, `src/adapters/{claude,codex,gemini}/`,
  `src/lifecycle/`, and `src/state/` implement a common discover/plan/apply/remove/verify contract
  per harness, with ownership tracked in a neutral ledger (`.doflow/state/`) instead of a
  Claude-anchored manifest. `install`/`update`/`remove` now route Claude and Gemini through the same
  live lifecycle path Codex already used.
- Generated `docs/capability-map.md` (registry-derived, three-harness) with a "Codex capability
  detail" appendix for surfaces too granular for the shared taxonomy.

### Changed

- **Claude's and Gemini's shared assets, hooks, and settings now install through the same
  registry/lifecycle path Codex already used**, via a new shared copy-tree engine
  (`src/adapters/copy-tree.js`) with per-file SHA-256 ownership tracking. `bin/mappings.conf`'s
  `[claude]`/`[codex]`/`[gemini]` sections are now fully empty — every asset those sections used to
  copy is adapter-owned; deployed output is unchanged (byte-identical, verified against this repo's
  own dogfooded install). Adding a new deployable file under `core/` now means declaring it in
  `core/registry/assets.yaml`, not adding a `bin/mappings.conf` line.
- **MCP server catalog consolidated to a single source.** `core/registry/mcp.yaml` is now the only
  MCP catalog; `core/.mcp.json` (the pre-registry duplicate) is removed. `src/mcp.js`,
  `src/codex-mcp.js`, and the Claude adapter's `discover()` all resolve known/selected servers from
  the registry.
- **Breaking (installed framework content — repository shape).** Canonical shared content moved
  from a flat `core/` into `core/shared/{guidance,skills,templates,scripts,agent-specs}/`; Codex- and
  Claude-native assets moved into `core/harnesses/{codex,claude}/`; Gemini's adapter defaults moved
  under `core/harnesses/gemini/settings/`. `core/.claude-plugin/` and `core/.codex-plugin/` remain at
  `core/` (required by each tool's plugin-discovery convention) with explicit `skills`/`agents` path
  overrides pointing at the new `core/shared/` locations. `bin/mappings.conf`,
  `core/registry/{harnesses,assets}.yaml`, and hardcoded source constants in `bin/doflow.js` /
  `src/adapters/gemini/index.js` were repointed accordingly; deployed output is unchanged
  (byte-identical, verified against this repo's own dogfooded install).
- Gemini's instruction file mapping corrected from a stale `AGENTS.md` copy to the registry-declared
  `GEMINI.md`, reconciled through the Gemini adapter's managed section instead of a plain file copy.
- Retired `docs/codex-capability-map.md` (merged into `docs/capability-map.md`) and
  `core/shared/content-index.json` (a Phase-B compatibility index superseded by the actual move
  above).
- Dropped the redundant `codex-` filename prefix from Codex's hook scripts
  (`core/harnesses/codex/hooks/`) — directory-level namespacing already disambiguates them from
  Claude's identically-named scripts.
- Centralized the marker-removal logic the Claude and Codex adapters each carried as an identical
  private copy into a single `removeMarkedSection(file)` in `src/marker-merge.js` (renamed from
  `claude-md-merge.js` now that it's shared, not Claude-specific).

### Removed

- **Breaking (CLI).** `bin/sync.sh` and the repo-root `./sync.sh` wrapper are removed. `doflow`
  (via `npx doflow` or `bin/doflow.js`) is the only installer; anyone still invoking `sync.sh`
  directly must switch to the equivalent `doflow` subcommand (see `docs/setup.md`).
- `bin/sync-legacy.sh` (the frozen bash reference implementation) and `test/cli-parity.sh` (the
  harness that diffed `doflow.js` against it) are removed, along with `package.json`'s `parity`
  script. The parity net served its purpose during the registry migration — every phase was
  validated against it before this final removal — and is no longer needed now that `doflow.js` is
  the only installer.

### Fixed

- **Codex lifecycle hooks were non-functional after the repository-shape move above.** Five hook
  scripts (`session-start.sh`, `session-end.sh`, `stop-check.sh`, `subagent-audit.sh`,
  `user-prompt-submit.sh`) were thin wrappers delegating to a differently-named real
  implementation; dropping their `codex-` prefix collided each wrapper's filename with its own
  delegation target, causing infinite self-recursion on every invocation. Separately,
  `deployCodexHooks` only ever copied files named literally inside a `hooks.json` command string,
  so `lib.sh` and two guard-config files (sourced/read at runtime, never named in a command) were
  silently missing from every real install. Both fixed: the deploy step now copies every file in
  the hooks source directory, and the five wrappers delegate to a distinctly-named `.impl.sh` copy
  instead of a same-named sibling.
- `update --dry-run` for an MCP-only change no longer falsely claims a backup will be created —
  its preview message now uses the same guard as the real backup-creation path.

## [0.6.4] - 2026-07-24

### Added

- **Claude Code marketplace plugin distribution.** `core/.claude-plugin/` now contains the
  marketplace registry and DoFlow plugin manifest, pointing to the canonical `core/` content tree.

## [0.6.3] - 2026-07-24

### Changed

- **`core/skills/` audited and rewritten for concrete mechanics.** A `/skill-creator` benchmark
  found `do-pm`/`do-spawn`/`do-task` functionally redundant (all three classify-and-delegate a
  request) and `do-improve`/`do-cleanup`'s boundary unenforced in practice (a cleanup-scoped run
  drifted into full logic restructuring on an ambiguous prompt). `do-spawn` and `do-task` are
  merged into `do-pm` (absorbing its Epic/Story/Task depth option and explicit Validate step);
  `do-cleanup` is merged into `do-improve` via a `--type cleanup` value. 16 of the remaining 26
  skills — `do-analyze`, `do-troubleshoot`, `do-reflect`, `do-build`, `do-test`, `do-git`,
  `do-estimate`, `do-spec-panel`, `do-select-tool`, `do-research`, `do-index`, `do-explain`,
  `do-implement`, plus a light touch on `do-document` — are rewritten from generic templated
  boilerplate to skill-specific Behavioral Flow steps, each benchmarked old-vs-new with zero
  regressions. Skill count in `core/skills/` drops from 31 to 28; `README.md`, `ARCHITECTURE.md`,
  `docs/index.md`, `docs/reference.md`, and `docs/guide.md` updated to match. `do-help` rewritten
  to enumerate the live skill set instead of a hardcoded table, so this doesn't drift again the
  same way. Full details: `agent-docs/doflow/010-skills-core-refactor/`.

## [0.6.2] - 2026-07-23

### Changed

- **`install`/`update` no longer overwrite a target project's existing `CLAUDE.md`.** doflow's
  content now lives inside a clearly delimited, always-regenerated marked section
  (`<!-- doflow:start -->` … `<!-- doflow:end -->`); a pre-existing hand-authored `CLAUDE.md`
  gets that section appended after its own content instead of replaced wholesale, and a file
  that already has the marked section only has that span refreshed — everything else in the
  file is preserved byte-for-byte. Applies identically to `install` and `update`, global and
  project scope. `.mcp.json` needed no change — it was already read-merge-write via `src/mcp.js`.

## [0.6.1] - 2026-07-22

### Changed

- **`do-brainstorm` and `do-design` now resolve every open question to zero before writing
  their artifact**, instead of letting up to 3 `[NEEDS CLARIFICATION]` markers pass through
  unresolved. Ambiguities surfaced during dialogue are partitioned into independent questions
  (batched up to 4 per `AskUserQuestion` call) and dependent ones (asked individually, in
  order); a user who explicitly defers is recorded as a traceable assumption in a new §8
  "Assumptions" section (added to both `requirement-template.md` and `design-template.md`)
  instead of leaving the ambiguity open. `do-flow`'s Gate 0 description is updated to reflect
  that it's now a safety net for an aborted session, not the normal path.

## [0.6.0] - 2026-07-21

### Added

- **`--contracts` now generates a `default/` artifact per dependency**, alongside the existing
  `code/`/`data/`/`mock/` frames: a compilable default implementation of the dependency's
  interface, so a reviewer (or the consuming task's own in-scope code) has something to read and
  compile against immediately, not just a shape to hand-implement first. Every method resolves to
  one pinned, language-family-specific "not implemented" signal (a new Default-Implementation
  Grammar table in `contracts.md` — e.g. Java/Kotlin throw `UnsupportedOperationException`, C#
  throws `NotImplementedException`, Python raises `NotImplementedError`, Go returns a zero value +
  error) — never real business logic, never a guessed behavior. Generated for both local-inference
  and documented (`contract-doc:`) dependencies alike; skipped entirely for the
  `inferred_language: unresolved` (generic-pseudocode) case, which has no execution semantics to
  carry a "not implemented" signal.
  This is the new default `--contracts` behavior, no flag required — `generation_hash` now also
  covers `default/`'s generated content, so a contract frame generated before this change is
  correctly flagged stale (not silently treated as current) the next time `--contracts` runs.

## [0.5.0] - 2026-07-17

### Added

- **`do-document --type feature`**: generates feature-level documentation (C4 context/container
  diagrams, sequence diagrams, a data model section, an API spec section) backed by new reference
  templates (`api-reference.md`, `feature-flow.md`, `user-guide.md`), alongside expanded usage
  examples and tool-coordination notes in `do-document/SKILL.md`.
- **`contract-doc:` field for `/do-plan` tasks**: an optional field, set alongside `depends-on:`,
  for a dependency with no local repo (a vendor API, a SaaS integration) that nonetheless has a
  documented contract. Points to a doc built from the new `templates/doflow/contract-doc-template.md`
  (pinned `## Methods`/`## Types`/optional `## Webhook` structure, reusing `--contracts`'s own
  generic-pseudocode grammar). When set, `/do-execute-plan --contracts` mechanically generates a
  real frame from that doc — `code/`/`data/`/`mock/`, rendered in the *consuming* task's own
  inferred language — instead of silently skipping the dependency, its default behavior when
  `contract-doc:` is absent. A non-compliant doc target surfaces an explicit warning rather than a
  silent skip or a guessed frame; multiple tasks referencing the same non-local dependency must
  agree on `contract-doc:` (same target, or none) or the same warning applies.

### Changed

- `--contracts` service-boundary detection is now generic: instead of matching a `files:`/
  `depends-on:` path against a fixed three-name root list (`sources/`, `sources-rf/`, `clients/`),
  it walks up to the nearest ancestor that is a distinct git repo or contains a known build/
  package manifest — the same signal step 4's language inference already uses — falling back to
  the path's own containing directory (never the consuming repo's own root) when no such ancestor
  exists. This means `--contracts` now works in any consuming repo's layout, not only one shaped
  like a specific multi-service container workspace. `integration_style` (`network`/`in-process`)
  is derived the same way — from how the boundary was found, not a named-root/known-monolith list.
  When a dependency's language can't be inferred, the generated frame is now structurally-valid
  generic pseudocode (`code/interface.pseudo`, `data/types.pseudo`, `mock/interface.pseudo` —
  fixed grammar, explicit banner comment) instead of a prose placeholder. Both are deliberate
  extensions of `--contracts`'s existing behavior, not bug fixes; the resolved-language success
  path (real native-language declarations) is unchanged.

## [0.4.0] - 2026-07-16

### Added

- **Cross-service branch management** for `/do-plan`/`/do-execute-plan`: when a feature spans
  multiple independent git repos, `do-plan` now derives a per-repo branch name (an optional
  PBI/ticket ID + the feature slug, e.g. `feat/EDP-147-some-feature`) and writes a Repo Branch Plan
  into `plan.md`, resolving each repo via a nearest-`.git` walk-up from task `files:`/`depends-on:`
  metadata rather than a hardcoded folder-name list. `do-execute-plan` lazily creates or checks out
  each repo's branch right before its first task, always checking for a dirty working tree before
  branch existence so it never silently continues over uncommitted work — and re-checks any repo
  left `blocked` rather than trusting a stale status. Status is tracked in a Repo Branch Status
  table in `state.md`. `do-brainstorm` gains an optional `**Ticket:**` header field, captured only
  when the user references a PBI/epic during discovery.

### Changed

- `--contracts` flag on `/do-execute-plan` now generates an actual code frame per dependency
  service — method/interface signatures and native-language type/DTO shapes only, zero
  implementation logic — instead of an empty `code/`/`data/`/`mock/` scaffold. Language is
  inferred from the dependency service's own repo (build/package manifest first, file-extension
  frequency fallback, generic placeholder if inconclusive), never hardcoded. This is a deliberate
  change to an already-shipped flag's behavior, not a bug fix; `manifest.yaml`'s `generation_hash`
  now also covers the inferred language and which signal produced it, so a change in the
  dependency service's own language/build setup between runs is still correctly detected as stale.

## [0.3.1] - 2026-07-15

### Fixed

- **Project-scoped resolver lookups:** the `RESOLVER`/`SYNC`/`PREREQ` bash snippets in
  `do-brainstorm`, `do-design`, `do-plan`, `do-execute-plan` (both its resolver and prereq-gate
  lookups), and `do-constitution` only checked the global config dir and the do-flow dev tree —
  neither matches a project-scoped install (a target project's own `.claude/`, e.g. doflow
  installed at a multi-service container workspace root). `/do-execute-plan --contracts` (and
  every other chain skill) failed to find `do-paths.sh` outright in this scope, reproduced against
  a real workspace. Now walks upward from `$PWD` looking for `.claude/scripts/doflow/bash/<script>`.
  `pre-implement-gate.sh` gets the equivalent fix via `${CLAUDE_PROJECT_DIR}` — the env var hook
  subprocesses actually receive (skills' own Bash calls do not, verified against official docs) —
  where it previously had no project-scoped fallback at all and silently fail-opened.
- **MCP config merge:** `mergeKnownServers` (backing both the global `~/.claude.json` and
  project-scoped `<dir>/.mcp.json` writers) reset a hand-edited known-server definition — a
  customized arg, an extra env var — back to its shipped `core/.mcp.json` default every time that
  server was reselected on install/update. Now only writes the shipped default the first time a
  name is newly selected; an already-present definition is left untouched.

### Changed

- Removed the dev-tree fallback branch (`core/scripts/doflow/bash/...`) from every resolver-lookup
  snippet above — it only ever matched inside the do-flow source repo itself, so it was dead
  code/token cost on every real install now that the project-scoped walk-up covers the do-flow
  repo's own dogfooded use equally well. Swept `core/` for the same core/-prefixed-path leak class
  already fixed once in 0.3.0 and found four more instances (`RULE_02_WORKFLOW.md`,
  `hooks/lib.sh`, `hooks/skill-config-audit.sh`, `scripts/doflow/bash/do-paths.sh`) plus the
  `DOFLOW_CHAIN.md` note describing the now-removed dev-tree special case.

## [0.3.0] - 2026-07-15

### Added

- `--contracts` flag on `/do-execute-plan`: scaffolds `agent-docs/doflow/<slug>/contracts/<service>/`
  (`code/`, `data/`, `mock/`, plus a `manifest.yaml`) for services a plan depends on but doesn't
  build itself, derived from `plan.md`'s task list — lets cross-service work proceed against an
  agreed contract instead of blocking on the dependency. Standalone and idempotent; does not
  change `--dry-run`'s existing no-op/preview semantics.
- `depends-on:` — new optional field on `plan.md` tasks (alongside `owner:`/`files:`), populated by
  `/do-plan` to mark a task's dependency on an external service with no owning task in the same
  plan. Read by `--contracts` to decide which services to scaffold.
- **C4 System Overview section** in `design-template.md` (Context + Container Mermaid diagrams),
  produced by `/do-design` as the visual complement to its existing Architecture Approach section.

### Fixed

- **Non-git root feature resolution:** `do-paths.sh` previously derived the active feature
  exclusively from the git branch, so a non-git root (e.g. doflow installed at a multi-service
  container root, above the actual git sub-repos) always reported `feature_slug: null` —
  a false "no active feature" gate failure regardless of whether `requirement.md`/`design.md`/
  `plan.md` genuinely existed. Now falls back to scanning `agent-docs/doflow/` directly: one
  candidate auto-selects; zero is genuinely no active feature; two or more surfaces via a new
  `candidate_slugs` field for the calling skill to disambiguate with `AskUserQuestion` (new
  `--slug=<slug>` override forces resolution after disambiguating). `do-brainstorm`, `do-design`,
  `do-plan`, `do-execute-plan`, and `do-flow` all updated to detect and resolve this case
  themselves, so a disambiguation made in one phase actually propagates to the next instead of
  silently creating a duplicate feature directory.
- `--contracts`'s idempotency no longer silently overwrites a contract scaffold when the source
  `plan.md` tasks have changed since it was generated — now warns instead of clobbering
  potentially manually-edited `code`/`data`/`mock` content.
- Candidate-slug scanning no longer misfires on a stray non-numeric directory under
  `agent-docs/doflow/` (a `notes/` folder, `.archive/`, a manual-cleanup leftover).
- Fully qualified previously-bare `contracts/<service>/...` path references to
  `agent-docs/doflow/<slug>/contracts/<service>/...` throughout `do-execute-plan`'s skill files.
- Installed docs (`DOFLOW_CHAIN.md`, `pm-agent.md`, two hook-script comments) no longer contain
  dev-tree-only `core/`-prefixed paths that read as broken once actually installed — confirmed
  live against a real installed copy, not just theoretically.

### Changed

- `do-execute-plan/SKILL.md`'s `--contracts` algorithm extracted to a co-located `contracts.md`,
  read only when `--contracts` is the active flag (progressive disclosure per Anthropic's Agent
  Skills best practices) — `SKILL.md` no longer pays that token cost on every other invocation
  (`--next`/`--phase`/`--all`/`--resume`/`--dry-run`). 105 → 87 lines.

## [0.2.0] - 2026-07-15

### Changed

- **Breaking (installed framework content):** consolidated the doflow spec-driven chain.
  `do-spec` merged into `do-brainstorm` (which now creates the feature branch/dir and writes
  `requirement.md` as part of its own Socratic-discovery flow); `do-tasks` merged into `do-plan`
  (writes the dependency-ordered task checklist as a rigid subsection inside `plan.md`, no
  separate `tasks.md`). `do-design` gained the same concrete resolver/file-write treatment,
  writing `design.md`. Artifact root renamed `agent-docs/specs/<slug>/` →
  `agent-docs/doflow/<slug>/`. The implement-phase hard gate now requires `requirement.md`,
  `design.md`, and `plan.md` (previously `plan.md`+`tasks.md` only — `design.md` is newly
  mandatory). `do-flow`'s auto-chain sequence and gate names updated to match; `do-constitution`
  no longer runs as an implicit phase-0 of `do-flow` — it stays a standalone, manually-invoked
  skill. In-flight `agent-docs/specs/<slug>/` feature directories from before this change are
  not auto-migrated.
- **Breaking:** retired `/do-load` and `/do-save`. Session-memory restoration
  (`last-compact-summary.md`, `uncommitted-warning.txt`) is now handled automatically by
  `user-prompt-submit.sh` — direct injection on the first prompt, no manual command needed.
  `pm-agent` reads/writes the underlying files directly.
- **Breaking (installed framework content):** replaced the `do-review` chain phase (code quality
  + `requirement.md`/`plan.md` traceability) with `do-code-review`, a portable, tool-agnostic
  code-quality skill covering 13 languages via dispatch rules, per-language rule files, and
  deterministic analyzer scripts (`pr_analyzer.py`, `code_quality_checker.py`,
  `review_report_generator.py`). `do-code-review` does not check requirement/task traceability —
  the doflow chain's Gate-B review step is now code-quality only. Every chain skill
  (`do-flow`, `do-brainstorm`, `do-execute-plan`, `do-pm`, `do-help`) and doc reference to
  `/do-review` was repointed to `/do-code-review`.
- **Breaking (installed framework content):** renamed `core/reference/` → `core/references/`;
  removed the standalone `JAVA_CODING_RULE.md`/`CODE_REVIEW_CHECKLIST.md` reference docs and the
  `code-conventions`/`java-conventions` skills (superseded by `do-code-review`'s per-language
  rule files). Removed the now-redundant `code-reviewer` agent (14 agents remain);
  `do-code-review` is self-contained and does not dispatch to it.

### Removed

- `do-spec`, `do-tasks`, `do-load`, `do-save`, `do-review`, `code-conventions`, `java-conventions`
  skills.
- `code-reviewer` agent.
- `core/reference/JAVA_CODING_RULE.md`, `core/reference/CODE_REVIEW_CHECKLIST.md`.

## [0.1.1] - 2026-07-13

### Fixed

- Retry `EAGAIN` on stdin reads left non-blocking by raw-mode prompts, instead of failing the
  prompt closed (`src/prompt.js`, `src/mcp.js`).

## [0.1.0] - 2026-07-09

### Added

- First public DoFlow release.
- Added the `doflow` CLI installer for Claude, Codex, and Gemini configuration targets.
- Added shared core rules, skills, agents, hooks, MCP configuration, and documentation.
- Added Node test coverage for install, update, rollback, diff, backup, MCP, and hook workflows.
