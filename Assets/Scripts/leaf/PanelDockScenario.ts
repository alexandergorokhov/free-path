// Owns: LEAF check that the menu gets out of the way: in front while choosing; once a destination is picked it shrinks to the preview stand-in strip low and to the right (still there mid-walk); Menu (= saying "menu") brings the full menu back in front, Hide menu puts it away; stays away on arrival (Pip says you are there).  Talks to: the scene through SIK interactables; TripController, TripPanelDock, TripPanelUI (read only), the camera.  Must not: call TripController or TripPanelDock methods.
import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {TripController} from "../TripController"
import {TripPanelDock} from "../TripPanelDock"
import {TripPanelUI} from "../TripPanelUI"

@component
export class PanelDockScenario extends Scenario {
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

  /** The panel's position in camera space (cm: x right, y up, -z ahead). */
  private panelInCamera(panel: SceneObject, cam: SceneObject): vec3 {
    const ct = cam.getTransform()
    const d = panel.getTransform().getWorldPosition().sub(ct.getWorldPosition())
    return ct.getWorldRotation().invert().multiplyVec3(d)
  }

  async run(): Promise<void> {
    await sleep(800)
    const trip = findSceneObjectByName("Trip").getComponent(TripController.getTypeName()) as TripController
    const panelSo = findSceneObjectByName("TripPanel")
    const dock = findSceneObjectByName("Trip").getComponent(TripPanelDock.getTypeName()) as TripPanelDock
    const ui = panelSo.getComponent(TripPanelUI.getTypeName()) as TripPanelUI
    const cam = findSceneObjectByName("Camera Object")

    await this.pinch("QR-Scan")
    expect(dock.mode).toBe("front")
    await this.pinch("Mode-walk")
    await this.pinch("Place-store")
    await this.until("docked", () => dock.mode === "dock", 2000)
    expect(trip.menuOpen).toBe(false)
    expect(ui.isCompact).toBe(true)
    await sleep(800)
    let p = this.panelInCamera(panelSo, cam)
    print(`[PanelDock] docked at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`)
    // Out of the way: right of and below the centre of view, still in front of you.
    expect(p.x > 6).toBe(true)
    expect(p.y < -3).toBe(true)
    expect(p.z < -40).toBe(true)

    // Menu (stands in for saying "menu"): the full menu, on the right so the way ahead stays clear.
    await this.pinch("MenuBtn")
    await this.until("menu back", () => dock.mode === "front", 2000)
    expect(trip.menuOpen).toBe(true)
    expect(ui.isCompact).toBe(false)
    await sleep(800)
    p = this.panelInCamera(panelSo, cam)
    // Right of centre (its left edge, at 0.7 x 30 cm wide, clears the middle), not off past the Specs view.
    expect(p.x > 9 && p.x < 16).toBe(true)
    // Hide menu: away again.
    await this.pinch("MenuBtn")
    await this.until("menu away", () => dock.mode === "dock", 2000)

    await this.pinch("DemoWalk")
    await this.until("walking", () => trip.cursor!.progressM > 4, 10000)
    p = this.panelInCamera(panelSo, cam)
    print(`[PanelDock] mid-walk at ${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`)
    expect(p.x > 4).toBe(true)
    expect(p.y < -2).toBe(true)
    expect(p.z < -30).toBe(true)

    await this.until("arrived", () => trip.cursor!.status === "arrived", 30000)
    await sleep(300)
    // Arriving does not throw the menu back in front of you: Pip says you are there, "menu" brings it back.
    expect(trip.menuOpen).toBe(false)
    expect(dock.mode).toBe("dock")
  }
}
