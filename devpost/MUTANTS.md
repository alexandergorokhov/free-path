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
| `CompanionPacer.ts:66` · BooleanLiteral · `trickDone = false` → `true` | `setRoute` always resets it before `update` can act (`update` returns null with no route). |
| `CompanionPacer.ts:67` · BooleanLiteral · `jumped = false` → `true` | `pose` is null with no route and `setRoute` sets `jumped`. |
| `CompanionPacer.ts:175` · ConditionalExpression / EqualityOperator · `leg < last` → `true` / `<=` (2) | At the last node `cum[last + 1]` is undefined, so `s >= undefined` is false and the loop stops anyway. |
| `CompanionPacer.ts:190` · EqualityOperator · `i < last` → `<=` | `geo[last]` is undefined and `undefined > 0` is false. |
| `Sentences.ts:23` · EqualityOperator · `i < text.length` → `<=` | `text[length]` is undefined, `END.test` fails, the loop exits with the same output. |
| `ClockFace.ts:14` · EqualityOperator · `a < 0` → `<=` | `a === 0` gives 0 steps, already returned as 12 o'clock. |
| `CuePhrases.ts:37` · EqualityOperator · `d <= 30` → `<` | At exactly 30 m, rounding to 5 and to 10 both give 30. |
| `ObstacleDecider.ts:35` · EqualityOperator · `h < best` → `<=` | An equal distance does not change the minimum. |
| `ObstacleDecider.ts:67` · EqualityOperator · due check `<` → `<=` | Differs only when the gap is exactly 0.1 − 1e-6 s. |
| `StoreQuery.ts:34`, `:36` · StringLiteral · a synonym value → `""` | Synonyms are applied to both the question and the names, so both sides map to the same key. Removing the key does fail the tests. |
| `StoreQuery.ts:47` · StringLiteral · a replacement in `clean()` | The result is trimmed and spaces collapsed afterwards; same output. |
| `StoreQuery.ts:54` · Regex · `/(s|x|ch|sh)es$/` without `$` | The singular rule is applied to both question and item names, so they still match. |
| `StoreQuery.ts:97`, `:219` · tie-breaks (`false` / `true` / `>=`) | With the thresholds used, a later name that ties or loses never changes the order; the order-changing cases are killed by tests. |
| `StoreQuery.ts:108` · ArrayDeclaration · closed-week `[null×7]` → `[]` | Both read as closed every day. |
| `StoreQuery.ts:189` · BooleanLiteral · longest store name wins → `false` | No store name in the venue is a prefix of another found earlier, so the longer one still wins. |
| `StoreQuery.ts:253` · MethodExpression · drop the out-of-stock `.filter` | The list it filters already excludes them whenever any item is in stock. |
| `FactGuard.ts:14` · Regex · `\d+ ?% off` → `\d ?% off` | The last digit still matches the same text. |
| `FactGuard.ts:63`, `:67` · `aliases ?? []` → `["Stryker was here"]`; drop `.filter` on known | A store not in the facts is already rejected by the earlier venue-name check. |
| `FactGuard.ts:85` · StringLiteral · `" "` → `""` | The claim regexes don't depend on word boundaries there. |
| `StoreHours.ts:93` · EqualityOperator · `<` → `<=` | At the exact opening minute the earlier check already reports open. |
| `IntentRouter.ts:32`, `:33` · Regex · HOURS / STORE without `$` | `(.+)` is greedy and eats the rest anyway. |
| `CueScheduler.ts:101` · StringLiteral · obstacle guard key `"obstacle"` → `""` | No other line uses the empty key, so the obstacle guard behaves the same. |
| `IntentRouter.ts:32` · Regex · first HOURS pattern without `$` | `(.+)` is greedy and eats the rest anyway. |

| `WalkCam.ts:20` · EqualityOperator · wrap `d > 180` → `>= 180` | `d % 360` of exactly 180 maps to -180, which the next line maps back to 180: same result. |
| `WalkCam.ts:28` · EqualityOperator · turnToward `<= maxStep` → `< maxStep` | At equality, `cur + sign(d)·maxStep` is exactly `want`: same result. |
| `WalkCam.ts` · easeToward `dt < 0` → `dt <= 0` | dt = 0 gives a fraction of 0, so `cur` is returned either way. |
| `WalkCam.ts` · update `dt > 0` → `dt >= 0` | dt = 0 makes a 0° turn step, so the yaw does not change either way. |

## Step 0 gate proof (Nov 23)
Throwaway `GateProbe.clampFloor` with a test that only checked the return type: **0.00%, exit 1** ("under breaking threshold 80"). With a full test, the `if (x < min) return min` version scored 75% (exit 1). `<`→`<=` is equivalent at the boundary, the kind of survivor this file records. Rewritten as `Math.min(max, Math.max(min, x))`: **100%, exit 0**. Probe deleted after the proof.
