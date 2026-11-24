// Owns: the list of LEAF scenarios.  Talks to: LEAF scenario manager.  Must not: hold test logic.
import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {ScanModeRouteScenario} from "./ScanModeRouteScenario"
import {SmokeScenario} from "./SmokeScenario"

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    {id: "smoke", typename: SmokeScenario.getTypeName()},
    {id: "scan-mode-route", typename: ScanModeRouteScenario.getTypeName()},
  ]
}
