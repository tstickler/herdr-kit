# Council

Get independent answers to one topic from every available harness, one rebuttal round, then a synthesis.

1. Apply [the worker instructions](workers.md) with role `council`. Without `harness=`, the resolver
   returns every installed harness. Two rounds need at least two members: with one, run round 1 only
   and say so.
2. Make a run directory with `mktemp -d /tmp/herdr-council.XXXXXX`. Write `brief.md` there: the
   topic, plus every piece of this conversation it depends on (decisions already made, constraints,
   relevant paths). Members know only what the brief says. Don't put your own leaning in it.
3. **Round 1.** Each member's brief is `brief.md` plus its own report path, `r1-<harness>.md`. Name
   members `council-<slug>-<harness>`. Launch them all, then wait on each terminal ID. Don't kill
   them: round 2 reuses their context.
4. **Round 2.** Once every round-1 member has reported or failed, `hc send` each member that wrote a
   report: "Round 2: read <the other r1 paths>. Write your rebuttal to <run>/r2-<harness>.md." Send
   them all, then wait on each. A member that failed round 1 sits out round 2.
5. Write `synthesis.md` in the run directory. Check claims about the code against the code first.
   Cover: where they agree; disagreements still open after round 2, with who holds which side and
   who changed position; points only one member raised that matter; and your recommendation. Name
   the harness and template behind each point.
6. Give the user the synthesis summary with the run directory path. Kill and remove the member
   terminals. Ask before acting on the recommendation.
