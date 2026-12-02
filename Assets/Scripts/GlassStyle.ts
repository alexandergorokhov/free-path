// Owns: the shared look of every panel: square corners and a semi-transparent dark "glass" fill for the UI Kit back plate, buttons and Pip's caption, plus a thin light edge.  Talks to: UI Kit BackPlate / Button visuals and Text background settings (looks only).  Must not: change sizes, layout, text, or any trip state.
import {BackPlate} from "SpectaclesUIKit.lspkg/Scripts/BackPlate"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"

/** Fill behind panels and captions: dark and see-through (the Specs display is additive, so dark reads as clear glass). */
export const GLASS_FILL = new vec4(0.05, 0.08, 0.12, 0.72)
/** Thin light edge so a see-through panel still has a clear outline. */
export const GLASS_EDGE = new vec4(0.55, 0.85, 1, 0.8)
/** Button fill opacity: a little stronger than the panel so buttons read as buttons. */
export const BUTTON_OPACITY = 0.8

type RoundedRect = {
  gradient: boolean
  backgroundColor: vec4
  cornerRadius: number
  border: boolean
  borderSize: number
  borderColor: vec4
}

/** Square, semi-transparent back plate with a thin light edge. Safe to call again after a resize. */
export function glassPlate(plate: BackPlate): void {
  const apply = () => {
    // UI Kit keeps the plate's RoundedRectangle private; it is the only way to style it.
    const rr = (plate as unknown as {roundedRectangle?: RoundedRect}).roundedRectangle
    if (!rr) return
    rr.gradient = false
    rr.backgroundColor = GLASS_FILL
    rr.cornerRadius = 0
    rr.border = true
    rr.borderSize = 0.18
    rr.borderColor = GLASS_EDGE
  }
  if (plate.initialized) apply()
  else plate.onInitialized.add(apply)
}

/** Square corners and a see-through fill on a UI Kit button (re-apply after any resize: Button resets its radius). */
export function glassButton(btn: Button): void {
  const apply = () => {
    const v = btn.visual as unknown as {cornerRadius?: number} | undefined
    if (v && "cornerRadius" in v) v.cornerRadius = 0
    btn.opacity = BUTTON_OPACITY
  }
  if (btn.initialized) apply()
  else btn.onInitialized.add(apply)
}

/** A square glass box behind a Text (used for Pip's caption bubble). */
export function glassText(t: Text, marginCm: number): void {
  const bg = t.backgroundSettings
  bg.enabled = true
  bg.fill.color = GLASS_FILL
  bg.cornerRadius = 0
  bg.margins = Rect.create(marginCm, marginCm, marginCm * 0.6, marginCm * 0.6)
}

/** Read by LEAF: the plate is square and see-through. */
export function plateIsGlass(plate: BackPlate): boolean {
  const rr = (plate as unknown as {roundedRectangle?: RoundedRect}).roundedRectangle
  return !!rr && rr.cornerRadius === 0 && rr.backgroundColor.w < 1 && !rr.gradient
}

/** Read by LEAF: the button is square and see-through. */
export function buttonIsGlass(btn: Button): boolean {
  const v = btn.visual as unknown as {cornerRadius?: number} | undefined
  return !!v && v.cornerRadius === 0 && btn.opacity < 1
}
