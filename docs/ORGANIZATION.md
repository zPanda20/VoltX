# How VoltX gets built

One Claude Code project. The project chat is the **lead**: it plans, hands out work and reports to Luke. It does not write features itself. **Threads** do the work, each on its own branch, one lane each.

## Project setup (Luke, once)

1. Install the Claude GitHub App on `zPanda20/VoltX` and `zPanda20/race-manager-3d-engine`.
2. At claude.ai/code, open **Projects**, then **New project**. Name it VoltX and add both repos.
3. In **Project settings > General**, paste the instructions below. Set the coordinator to Opus and new threads to Sonnet.
4. Check that memory is on in claude.ai settings, or project memory won't save.
5. Add your car references and favorite FE tracks to the **Context** tab when ready.

### Project instructions (paste this)

```
VoltX: a browser street-racing manager. Read CLAUDE.md, docs/ORGANIZATION.md and docs/DIVISION_OF_WORK.md before planning or starting any thread.

- You are the lead. Plan, delegate, check evidence, report. Keep reports short.
- Go wide: run as many threads as there are independent lanes. Until Milestone 1 passes, only the Core, Tracks and Cars lanes run.
- One thread per lane at a time. A thread edits only its lane's files.
- Use Opus first for important work, race rules, engine work and their reviews. Use Sonnet for exploring, tracks, data and routine fixes, and move up to Opus after two failed tries. Use Fable only when something is stuck.
- Review by risk: race rules and engine work get a full separate review. Other code gets one round of separate review. Liveries, tracks and small fixes need only passing tests and a screenshot.
- Start a new thread for each new piece of work, from the lane's status notes, instead of carrying on in a long one.
- Test small, then big: tune on one track with a few races, then run the full set of tracks and races once, before merging.
- Merge small fixes yourself once checks pass. Everything else waits for Luke.
- Never weaken a test or a target to make it pass. Ask Luke.
- If two attempts at one problem make no progress, stop and tell Luke. Try a fresh thread or question the approach.
- Record decisions and their reasons in project memory.
```

## What every thread is told

The lead writes each task with these five things:

1. **Build:** what, and which milestone it serves.
2. **Files:** what it may change. Everything else is off limits.
3. **Done:** the test, number or screenshot that proves it.
4. **Check:** how to run it.
5. **Report back:** short summary, evidence, open problems.

A new kind of work starts with a short plan and a list of ambiguities before code.

## Proving it works

Passing tests are not enough.

- Run the game in a real browser. Read the console: no errors.
- Screenshot anything visual. For motion, take a series over about one second and look for flicker, z-fighting, jitter and odd movement.
- Test small, then big: tune on one track with a few races, then run the full set of tracks and races once, before merging.
- Racing changes: run `npm run drama` and put the table in the PR, before and after.
- Same seed and commands must give the same race. Keep a test for it.
- 60 frames per second with 24 cars on a laptop.
- Match checking to the change: a new rule gets the full list, a label change doesn't.

## Review loop

How much review a PR gets depends on its risk:

- **Race rules and engine work:** a full separate review.
- **Other code:** one round of separate review.
- **Liveries, tracks and small fixes:** no review, only passing tests and a screenshot.

For a review, a separate thread gets `CLAUDE.md`, the task and the diff, not the builder's summary. Its job is to find problems. The builder fixes, the reviewer looks again. A full review is **three rounds at most.** A serious problem still open after that goes to Luke.

## Merging

The lead may merge a **small fix** (Default definition) when checks are green and it has a screenshot. All of these must be true:

- It fixes a bug. No new feature.
- Under about 100 changed lines, in one lane.
- Nothing visual, no change to shared data formats, no change in how races come out.
- Does not touch `CLAUDE.md`, `docs/` rules, targets, CI or the engine.

Everything else waits for Luke's "merge PR n".

## Engine changes

VoltX may open PRs on `race-manager-3d-engine`. Luke merges every one.

- First check for open engine PRs from other games.
- Add new behavior as an option that is off by default, so Parc Fermé and RallyX race the same as before.
- Run the engine's tests, then both games' tests against the new build.
- A merged version bump releases a tag automatically. Then VoltX moves its pin in a separate PR.

## Not losing things

- `CLAUDE.md`: what the game is. Only Luke approves changes.
- Project memory: decisions, why, and pitfalls.
- `docs/status/<lane>.md`: done, left to do, open problems. Updated in the same PR as the work, so a fresh thread can pick up from it.
- `docs/requests/<lane>.md`: changes a lane needs from another lane.

## Luke's part

Send references, pick tracks, approve merges, and watch the game at each milestone. Claude builds; direction and quality stay with Luke.
