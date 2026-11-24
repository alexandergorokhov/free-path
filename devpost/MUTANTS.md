# Surviving mutants

One line per surviving mutant we judge equivalent (cannot change observable behaviour). Every other survivor gets a test.
Format: `file:line · mutator · original → mutant · why it is equivalent`

| Mutant | Why equivalent |
|---|---|
| `RouteModel.ts:44` · EqualityOperator · `d < dist(current)` → `d <=` | Only changes which of two equally near unvisited nodes is settled first. Dijkstra still settles each node at its shortest distance, so route length is unchanged; only the choice between two equally short routes can differ. |
| `RouteModel.ts:52` · EqualityOperator · `d < known` → `d <= known` | Swaps the predecessor only when the new path is exactly as long. The result is still a shortest route (same `lengthM`), just a different one of equal length. |

## Step 0 gate proof (Nov 23)
Throwaway `GateProbe.clampFloor` with a test that only checked the return type: **0.00%, exit 1** ("under breaking threshold 80"). With a full test, the `if (x < min) return min` version scored 75% (exit 1). `<`→`<=` is equivalent at the boundary, the kind of survivor this file records. Rewritten as `Math.min(max, Math.max(min, x))`: **100%, exit 0**. Probe deleted after the proof.
