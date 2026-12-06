// Owns: the shared look of every panel: square corners and a semi-transparent cool "glass" tint for the UI Kit back plate, buttons and Pip's caption.  Talks to: UI Kit BackPlate / Button visuals and Text background settings (looks only).  Must not: change sizes, layout, text, or any trip state.
import {BackPlate} from "SpectaclesUIKit.lspkg/Scripts/BackPlate"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {GLASS} from "./core/GlassLook"

/**
 * Fill behind panels and captions: a cool blue-grey, mostly see-through. On Specs (an additive display) it reads
 * as a faint frosted tint behind bright text; in the preview it shows the scene through it.
 */
export const GLASS_FILL = new vec4(0.1, 0.14, 0.2, GLASS.fillAlpha)
/** Button fill opacity: a little stronger than the panel so buttons read as buttons. */
export const BUTTON_OPACITY = GLASS.buttonOpacity

type RoundedRect = {
  gradient: boolean
  backgroundColor: vec4
  cornerRadius: number
}

/** Square, semi-transparent back plate. */
export function glassPlate(plate: BackPlate): void {
  const apply = () => {
    // UI Kit keeps the plate's RoundedRectangle private; it is the only way to style it.
    const rr = (plate as unknown as {roundedRectangle?: RoundedRect}).roundedRectangle
    if (!rr) return
    rr.gradient = false
    rr.backgroundColor = GLASS_FILL
    rr.cornerRadius = 0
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
