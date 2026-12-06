// Owns: the scripted demo tour for the preview video: plays the demo story with pauses long enough to watch (scan → "take me to Northwind" → follow Pip, arrive → café via the lift → lift out, re-route → chat with Pip → ride → arrive → ask the mall (umbrellas) → voice guide + obstacle heads-up), and checks each beat happened.  Talks to: the scene through SIK interactables and the UI Kit text field (text set as if typed); TripController, ItemPeek, DemoCamera (read only); hides LEAF's own debug overlay while it runs. Preview-first: the walking-camera check only runs in the editor.  Must not: call TripController methods or change what the lens does (it only presses what a person would press).
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {TextInputField} from "SpectaclesUIKit.lspkg/Scripts/Components/TextInputField/TextInputField"
import {TripController} from "../TripController"
import {ItemPeek} from "../ItemPeek"
import {DemoCamera} from "../DemoCamera"

/** Pause after each beat so a viewer can read it (ms). */
const BEAT_MS = 3500

@component
export class DemoTourScenario extends Scenario {
  private interactor = new DefaultLeafInteractor()

  private async pinch(name: string): Promise<void> {
    const target = findInteractableByName(name, undefined, true)
    if (!target) throw new Error(`interactable "${name}" not found or not enabled`)
    await this.interactor.trigger(target)
    await sleep(300)
  }

  private async tryPinch(name: string): Promise<void> {
    try {
      await this.pinch(name)
    } catch (e) {
      print(`[Tour] clean-up: ${e}`)
    }
  }

  /** Puts the words in the box (as the keyboard would) and pinches Go; a short wait shows the typed words first. */
  private async type(words: string): Promise<void> {
    const box = findSceneObjectByName("TypedBox").getComponent(TextInputField.getTypeName()) as TextInputField
    box.text = words
    await sleep(1200)
    await this.pinch("TypedGo")
  }

  private async until(what: string, ok: () => boolean, timeoutMs: number): Promise<void> {
    for (let t = 0; t < timeoutMs; t += 100) {
      if (ok()) return
      await sleep(100)
    }
    throw new Error(`timed out waiting for: ${what}`)
  }

  /** Logs the beat (its actions are done), holds it so it can be watched, then logs its end (the video cut reads both). */
  private async beat(n: number, what: string, ms: number = BEAT_MS): Promise<void> {
    print(`[Tour] ${n}. ${what}`)
    await sleep(ms)
    print(`[Tour] ${n} end`)
  }

  private async walkTo(trip: TripController, what: string): Promise<void> {
    if (!trip.demoWalking) await this.pinch("DemoWalk")
    await this.until(what, () => trip.cursor !== null && trip.cursor.status === "arrived", 90000)
  }

  async run(): Promise<void> {
    await sleep(1500)
    const trip = findSceneObjectByName("Trip").getComponent(TripController.getTypeName()) as TripController
    const peek = findSceneObjectByName("ItemPeek").getComponent(ItemPeek.getTypeName()) as ItemPeek
    const rig = findSceneObjectByName("CameraRig").getComponent(DemoCamera.getTypeName()) as DemoCamera
    // Hide LEAF's on-screen debug line for the recording; always shown again, and the walk and guide stopped, even if a beat fails.
    const debugUi = findSceneObjectByName("LeafDebugUICamera")
    if (debugUi) debugUi.enabled = false
    try {
      await this.beats(trip, peek, rig)
    } finally {
      if (debugUi) debugUi.enabled = true
      // Best effort: a failing clean-up must not hide the real failure.
      if (trip.demoWalking) await this.tryPinch("DemoWalk")
      if (trip.guideOn) await this.tryPinch("VoiceGuide")
    }
  }

  private async beats(trip: TripController, peek: ItemPeek, rig: DemoCamera): Promise<void> {

    // 1. Scan the sign; step-free (Maya's profile).
    await this.pinch("QR-Scan")
    await sleep(1500)
    await this.pinch("Mode-stepFree")
    await this.beat(1, "scanned, step-free")

    // 2. One dictated line and the trip starts (said aloud on Specs; the preview types it). No store questions first.
    await this.type("Take me to Northwind")
    expect(trip.flow!.destination!.id).toBe("northwindDoor")
    await this.until("floor found", () => trip.floorFound, 4000)
    // A guide left on by an earlier run would hide the route.
    if (trip.guideOn) await this.pinch("VoiceGuide")
    await this.beat(2, "take me to Northwind")

    // 3. Walk there with Pip ahead; the camera walks with you.
    await this.pinch("DemoWalk")
    await sleep(500)
    // The walking camera is a preview stand-in; on Specs you walk.
    if (global.deviceInfoSystem.isEditor()) expect(rig.active).toBe(true)
    await this.walkTo(trip, "arrived at Northwind")
    await this.beat(3, "followed Pip, arrived at Northwind")

    // 4. To the café upstairs: the step-free route takes the lift.
    await this.type("Take me to the cafe")
    expect(trip.flow!.destination!.id).toBe("coffee")
    await this.until("floor found", () => trip.floorFound, 4000)
    // A short look at the new line, then walk at once (the beat plays behind Pip, not facing the shop).
    await sleep(1200)
    await this.pinch("DemoWalk")
    await this.beat(4, "café via the lift")

    // 5. HERO: the lift goes out of service while you roll; the line re-routes in front of you.
    await sleep(500)
    const lifts = trip.flow!.outOfService.length
    await this.pinch("LiftOut")
    expect(trip.flow!.outOfService.length).toBe(lifts + 1)
    await this.beat(5, "lift out, re-routed")

    // 6. Chat with Pip on the way (offline reply in this build, labelled).
    const answers = trip.answers
    await this.type("Pip, what's your favourite shop?")
    await this.until("Pip answers", () => trip.answers === answers + 1, 8000)
    await this.beat(6, "chat with Pip")

    // 7. Ride the lift (demo control), then arrive.
    if (!trip.demoWalking) await this.pinch("DemoWalk")
    await this.until("at the lift", () => {
      const c = trip.cursor
      if (c === null) return false
      const n = c.next()
      return c.status === "arrived" || (n.kind === "ride" && n.distanceM < 0.05)
    }, 90000)
    if (trip.cursor!.status !== "arrived") {
      await sleep(1500)
      await this.pinch("Ride")
      await this.walkTo(trip, "arrived at the café")
    }
    await this.beat(7, "arrived at the café", BEAT_MS + 2000)

    // 8. A short side beat: ask the mall (answer from store data, item peek, Sponsored chip). No trip.
    await this.type("Does anyone sell umbrellas?")
    expect(trip.lastIntent).toBe("store")
    expect(peek.hasModel).toBe(true)
    await this.beat(8, "does anyone sell umbrellas?", BEAT_MS * 2)

    // 9. Also: the voice-only guide and an obstacle heads-up (demo control; World Query hits are Specs-only).
    await this.type("Where's the toilet")
    await this.until("floor found", () => trip.floorFound, 4000)
    await this.pinch("VoiceGuide")
    expect(trip.guideOn).toBe(true)
    const cue = trip.lastCue
    await this.pinch("DemoWalk")
    await this.until("a spoken cue", () => trip.lastCue !== cue, 20000)
    await sleep(BEAT_MS)
    const heads = trip.headsUps
    await this.pinch("FakeObstacle")
    await this.until("heads-up", () => trip.headsUps === heads + 1, 3000)
    await this.beat(9, "voice guide + heads-up")
    print("[Tour] done")
  }
}
