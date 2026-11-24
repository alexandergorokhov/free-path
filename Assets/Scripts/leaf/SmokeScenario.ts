// Owns: LEAF smoke check that the Lens boots with its camera and SIK.  Talks to: the scene (read only).  Must not: change scene state.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"

@component
export class SmokeScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(500)
    const camera = findSceneObjectByName("Camera Object")
    expect(camera).toBeTruthy()
    expect(camera.enabled).toBe(true)
    expect(camera.getComponent("Component.DeviceTracking")).toBeTruthy()
    const sik = findSceneObjectByName("SpectaclesInteractionKit")
    expect(sik).toBeTruthy()
    expect(sik.enabled).toBe(true)
  }
}
