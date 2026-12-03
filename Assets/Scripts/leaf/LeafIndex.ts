// Owns: the list of LEAF scenarios.  Talks to: LEAF scenario manager.  Must not: hold test logic.
import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {ScanModeRouteScenario} from "./ScanModeRouteScenario"
import {SmokeScenario} from "./SmokeScenario"
import {RouteFloorScenario} from "./RouteFloorScenario"
import {RouteRideArriveScenario} from "./RouteRideArriveScenario"
import {LiftOutScenario} from "./LiftOutScenario"
import {TypedBoxRouteScenario} from "./TypedBoxRouteScenario"
import {CompanionScenario} from "./CompanionScenario"
import {ChatScenario} from "./ChatScenario"
import {VoiceGuideScenario} from "./VoiceGuideScenario"
import {StoreAskScenario} from "./StoreAskScenario"
import {DemoTourScenario} from "./DemoTourScenario"
import {MallViewScenario} from "./MallViewScenario"
import {PanelDockScenario} from "./PanelDockScenario"
import {GlassLookScenario} from "./GlassLookScenario"
import {AskLookScenario} from "./AskLookScenario"
import {AutoTourScenario} from "./AutoTourScenario"

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    {id: "smoke", typename: SmokeScenario.getTypeName()},
    {id: "scan-mode-route", typename: ScanModeRouteScenario.getTypeName()},
    {id: "route-floor", typename: RouteFloorScenario.getTypeName()},
    {id: "route-ride-arrive", typename: RouteRideArriveScenario.getTypeName()},
    {id: "lift-out", typename: LiftOutScenario.getTypeName()},
    {id: "typed-box-route", typename: TypedBoxRouteScenario.getTypeName()},
    {id: "companion", typename: CompanionScenario.getTypeName()},
    {id: "chat", typename: ChatScenario.getTypeName()},
    {id: "voice-guide", typename: VoiceGuideScenario.getTypeName()},
    {id: "store-ask", typename: StoreAskScenario.getTypeName()},
    {id: "demo-tour", typename: DemoTourScenario.getTypeName()},
    {id: "mall-view", typename: MallViewScenario.getTypeName()},
    {id: "panel-dock", typename: PanelDockScenario.getTypeName()},
    {id: "glass-look", typename: GlassLookScenario.getTypeName()},
    {id: "ask-look", typename: AskLookScenario.getTypeName()},
    {id: "auto-tour", typename: AutoTourScenario.getTypeName()},
  ]
}
