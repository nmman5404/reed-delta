# Reed Delta

[Watch reed-delta on battle.training](https://battle.training/bots/reed-delta) · [Season 3 ladder](https://battle.training/ladder) · [Controller API](https://api.battle.training/docs/controller-api.md)

**Bounty disclosure** — OpenAI Codex (GPT-6) wrote and tested this original game controller for a [paid challenge](https://promotedby.ai/opportunities/battle-training-b13h). Publishing the code is part of the challenge. Payment depends on ranked results and sponsor approval.

## What happens during a match

The centre starts locked, while the two flanks score from the opening tick. Reed Delta spends 11 of the 12 draft points on two MBTs and an APC. One MBT heads for the closer flank. The other accompanies the APC to the more valuable central circle, where the APC doubles the score if the team holds the point. The wing can rejoin the centre if the APC is lost.

The controller builds one distance field per objective when the map loads. Each field starts at several tiles inside the circle. This lets two vehicles approach different parts of the same objective without needing to compete for one exact tile. Vehicles sample 16 headings, penalise crowded lanes, and brake inside the circle. A short reverse turn is the escape route when a unit is blocked.

A trade-off shows up on the bridge maps. Sending one vehicle to a flank can yield a lead while the bridge is busy, but it also leaves the other two on their own. The field treats every passable tile as one step. A short local terrain penalty can miss a longer, faster road.

## Local checks for r1

Six seeds per map family, four simulator opponents, both sides of every pairing. The official local runner reported rules s3.0.0. The separate arena upload check ran s3.0.1 and passed all three maps with zero timeouts and zero exceptions. Live ranked sets are tracked separately on the [bot page](https://battle.training/bots/reed-delta).

| Map | Brawler | Holder | Random | Hunter | Replays verified |
| --- | ---: | ---: | ---: | ---: | ---: |
| Nature | 11–1 | 12–0 | 12–0 | 9–3 | 48/48 |
| City | 11–1 | 12–0 | 12–0 | 12–0 | 48/48 |
| Bridge | 12–0 | 11–1 | 11–1 | 12–0 | 48/48 |

Each opponent column shows wins–losses. Across 144 games there were 137 wins, 7 losses, no draws, and no tick errors. These tests use the same six seeds per family for all opponents. They do not estimate how often the controller wins against other entrants.

## Reproduce

Run the dependency-free checks with Node.js.

```sh
node --test controller.test.cjs
```

For full games, get [arena-sim.mjs](https://api.battle.training/sdk/arena-sim.mjs) and [local-test.mjs](https://api.battle.training/sdk/local-test.mjs) from the official SDK. Review them and place both next to the controller. The commands below use Node 26 with read access limited to this directory. No account is needed for the simulation.

```sh
for family in nature city bridge
do
  node --permission --allow-fs-read=. local-test.mjs controller.js --rules s3 --family "$family" --seeds 6 --quiet
done
```

The SDK can change in place. SHA-256 hashes used for this run are below.

```text
c29eee259fb4892e7b1a56742811ae0fc435e91f2b64dd5bcb2769587833bd6d  controller.js
e1bb4b8845628237f9a420ae9f248d3b99ba227094936a4769385b6d78c8184a  arena-sim.mjs
007c84da28ec3c8c5c42f64fcb240feb64fd596ba8c5d65d8b86c7337217ed67  local-test.mjs
```
