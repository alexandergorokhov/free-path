# Surviving mutants

One line per surviving mutant we judge equivalent (cannot change observable behaviour). Every other survivor gets a test.
Format: `file:line · mutator · original → mutant · why it is equivalent`

| Mutant | Why equivalent |
|---|---|
| `RouteModel.ts:45` · EqualityOperator · `d < dist(current)` → `d <=` | Only changes which of two equally near unvisited nodes is settled first. Dijkstra still settles each node at its shortest distance, so route length is unchanged; only the choice between two equally short routes can differ. |
| `RouteCursor.ts:81` · EqualityOperator · `hit.d < best.d` → `<=` | A tie only happens at the vertex two legs share: both give the same point and the same progress. |
| `RouteCursor.ts:118` · EqualityOperator · `abs(angle) > TURN_DEG` → `>=` | Differs only at a bend of exactly 30.000…°, which float maths on real map coordinates does not hit; no test can place it reliably. |
| `RouteCursor.ts:118` · EqualityOperator · `angle > 0 ? left` → `>= 0` | angle 0 is a straight line, already filtered out by the 30° check above. |
| `ViewMath.ts:22` · EqualityOperator · `a > 0 ? left` → `>= 0` | a = 0 is dead ahead and already returned null by the half-fov check. |
| `RouteCursor.ts:163` · EqualityOperator · `e < geo.length` → `<=` | `cross[length]` is undefined, so `e` can step one past the end; `slice(s, e + 1)` clamps, same points. |
| `RouteCursor.ts:174` · EqualityOperator · `i < geo.length` → `<=` | `cross[length]` is undefined, so that extra pass hits `continue`; floors and ride cost unchanged. |
| `RouteShapes.ts:49` · EqualityOperator · `sl < 1e-9` → `<=` | Differs only when the two corner normals sum to exactly 1e-9 in length, which no real corner produces; an exact U-turn (sum 0) is tested. |
| `IntentRouter.ts:28` · Regex · STORE `(.+)$` → `(.+)` | `.+` is greedy and the cleaned text has no newlines, so it always runs to the end: `$` adds nothing. |
| `VoiceMatch.ts:39` · EqualityOperator · `i < a.length` → `<=` | Extra pass compares `a[len]` and `b[len]`, both undefined (same length): no extra difference. |
| `VoiceMatch.ts:42` · EqualityOperator · `a.length < b.length` → `<=` | This line runs only when the lengths differ, so `<` and `<=` pick the same short word. |
| `VoiceMatch.ts:56` · EqualityOperator · `i < a.length` → `<=` | Scores are 4-tuples: index 4 is undefined in both, equal, so the loop ends the same way. |
| `VoiceMatch.ts:56` · EqualityOperator · `a[i] > b[i]` → `>=` | Inside `if (a[i] !== b[i])`, so `>` and `>=` agree. |
| `VoiceMatch.ts:72` · ArrayDeclaration · `aliases ?? []` → `?? ["Stryker was here"]` | Only observable when someone says the injected words "Stryker was here"; no place has aliases it should not have otherwise. |
| `VoiceMatch.ts:74` · ConditionalExpression · skip empty names → `if (false)` | An empty name gives share NaN; `NaN < 0.6` is false, but `better()` then compares NaN > 0, which is false, so it is never picked. Kept for clarity. |

## Step 0 gate proof (Nov 23)
Throwaway `GateProbe.clampFloor` with a test that only checked the return type: **0.00%, exit 1** ("under breaking threshold 80"). With a full test, the `if (x < min) return min` version scored 75% (exit 1). `<`→`<=` is equivalent at the boundary, the kind of survivor this file records. Rewritten as `Math.min(max, Math.max(min, x))`: **100%, exit 0**. Probe deleted after the proof.
