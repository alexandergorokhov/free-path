// Owns: LEAF check of the voice-only guide and obstacle heads-up: guide on → thread only, turn cues spoken from the clip set (no missing clips); fake obstacle → heads-up with the safety label.  Talks to: the scene through SIK interactables; TripController, RouteView, TripPanelUI (read only).  Must not: call TripController methods.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {TripController} from "../TripController"
import {RouteView} from "../RouteView"
import {TripPanelUI} from "../TripPanelUI"
import {HEADS_UP_LABEL} from "../core/ObstacleDecider"
import {CLIPS} from "../core/VoiceClips"

@component
export class VoiceGuideScenario extends Scenario {
  private interactor = new DefaultLeafInteractor()

  private async pinch(name: string): Promise<void> {
    const target = findInteractableByName(name, undefined, true)
    if (!target) throw new Error(`interactable "${name}" not found or not enabled`)
    await this.interactor.trigger(target)
    await sleep(300)
  }

  private async until(what: string, ok: () => boolean, timeoutMs: number): Promise<void> {
    for (let t = 0; t < timeoutMs; t += 100) {
      if (ok()) return
      await sleep(100)
    }
    throw new Error(`timed out waiting for: ${what}`)
  }

  async run(): Promise<void> {
    await sleep(800)
    const trip = findSceneObjectByName("Trip").getComponent(TripController.getTypeName()) as TripController
    const view = findSceneObjectByName("RouteView").getComponent(RouteView.getTypeName()) as RouteView
    const panel = findSceneObjectByName("TripPanel").getComponent(TripPanelUI.getTypeName()) as TripPanelUI

    // Every clip in the manifest is wired into the Lens.
    expect(trip.voiceOut!.clipCount).toBe(CLIPS.length)

    await this.pinch("QR-Scan")
    await this.pinch("Mode-stepFree")
    await this.pinch("Place-coffee")
    await this.until("floor found", () => trip.floorFound, 3000)

    if (!trip.guideOn) await this.pinch("VoiceGuide")
    expect(trip.guideOn).toBe(true)
    await sleep(200)
    expect(view.threadOnly).toBe(true)
    expect(view.chevronCount).toBe(0)
    expect(view.threadVisible).toBe(true)

    const cueBefore = trip.lastCue
    await this.pinch("DemoWalk")
    await this.until("a new turn or ride cue", () => trip.lastCue !== cueBefore && /turn|Lift/.test(trip.lastCue), 15000)
    expect(trip.voiceOut!.missing.length).toBe(0)

    const before = trip.headsUps
    await this.pinch("FakeObstacle")
    await this.until("heads-up", () => trip.headsUps === before + 1, 2000)
    expect(panel.status.indexOf(HEADS_UP_LABEL) >= 0).toBe(true)

    await this.pinch("DemoWalk")
    await this.pinch("VoiceGuide")
    expect(trip.guideOn).toBe(false)
  }
}
