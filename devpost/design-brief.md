---
status: approved
---

# Design brief: Find Your Way Inside

<!-- Filled in by plan-lens from the learner's interview. Use the learner's words. Mark any value they didn't choose as (default). -->

## The one spatial moment
A person in a wheelchair, or a person who has trouble walking, is in a huge indoor space (a mall) and needs to get somewhere step-free. They see a path at floor level in front of them that takes them there through lifts or accessible ramps, never stairs.

## Why it belongs on glasses
- Uses: draws in the world (the path is on the real floor, signs sit on the lift door and on the destination); leaves your body free (hands stay on the wheels or walking aid, eyes stay up).
- Why it's better than the phone or laptop version: no phone to hold while pushing a wheelchair, and no translating a 2D map into the real building. The route is drawn on the floor where you're going.

## Product or overlay
- Type: overlay. It responds to a real building and the person's real position.
- What the real version would sense: the building map is downloaded ahead of time. At the entrance, the person scans a QR code on the "You are here" sign with the glasses camera to set their start point. Then device tracking follows them.
- Stand-in for the preview:
  - A virtual mall built into the Lens: two floors with Coffee, Restroom and a Store, stairs, a lift and a ramp.
  - A virtual "You are here" sign with a QR code on it. **Pinching the QR code counts as the scan.**
  - A virtual lift with a **"Floor 2" button** inside. Pinching it takes the person up and the path continues on floor 2.

## Where things live
- Where the user is looking during the main task: down and ahead at the floor, from seated height.
- "You are here" sign: at the mall entrance where the person starts, about 1.5 m ahead (default), QR code at seated eye level, about 110–120 cm high (default), about 20 × 20 cm (default).
- List of places (Coffee, Restroom, Store): semi-transparent panel, a bit right of center, at seated eye level (about 110–120 cm high, default), about 60–80 cm away. Stays put in the room, doesn't move with the head. Large rows, one per place.
- Route path: on the floor (about 2 cm above, default), starting at the person's feet and running to the destination. Light, bright color (cyan, default), about 40 cm wide (default).
- Off-view arrow: on the floor near the person, pointing toward the path.
- "Take the lift to floor 2" sign: on the lift door.
- "Floor 2" button: inside the lift, at seated reach height (default).
- "You have arrived" sign: on the destination.
- Map button: at floor level to the person's left, out of the path, about 20 cm across (default). It travels with the person.

## Hands and input
- Start: pinch the QR code on the "You are here" sign.
- Pick a destination: pinch a place in the list. Or say the place name.
- Lift: pinch "Floor 2" inside the lift.
- Arrive: pinch the "You have arrived" sign. Or say "I have arrived."
- Bring the list back: pinch the map button at their left. Or say "map appear."
- Targets are big and highlight when aimed at. Pinching works from a distance by pointing, so nothing needs reaching down to the floor.
- Voice and the button that does the same job: place name = pinch the place; "I have arrived" = pinch the arrival sign; "map appear" = pinch the map button. Voice may not work in the preview, so the buttons carry the demo.

## When things show
- List of places: shows after the scan and when the map is called back; hides once a place is picked.
- Route path: shows once a place is picked; stays until arrival is confirmed.
- Off-view arrow: shows when the path is out of view (for about 1 s, default); hides when the path is back in view.
- "Take the lift to floor 2" sign: shows when the person reaches the lift; hides when they enter.
- "You have arrived" sign: shows when the person is within about 1.5 m of the destination (default); hides once they confirm.
- Map button: always available at their left after the first trip starts.
- If something needs attention out of view: the arrow on the floor pointing to the path.

## Done criteria
Each one can be checked in Lens Studio's preview.
1. Pinching the QR code on the "You are here" sign shows the list of places.
2. Pinching a place hides the list and shows a path on the floor from the person to that place.
3. Moving to the destination shows "You have arrived" on it. Pinching that sign confirms arrival.
4. Pinching the map button at the person's left brings the list back. Picking another place draws a new route.
5. The virtual building has stairs that would be the shorter way, but the route always goes via a lift or ramp instead. When it uses the lift, a "Take the lift to floor 2" sign appears on the door, and the "Floor 2" button inside continues the route upstairs.

## Out of scope
- A real QR scan, real building maps, and real position tracking (stand-ins in the preview).
- A voice-only guide, store questions, a companion, chat.
- Broken-lift re-routing.
- A corner menu fixed to the view.

## Risks and open questions
- Voice (place names, "I have arrived", "map appear") may not work in the preview. Buttons cover every voice action.
- Feel unproven: comfort and readability from a real wheelchair, tracking drift in a big real building, and real QR scanning only show on glasses.
- Which place sits on floor 2 wasn't decided. Default: Coffee on floor 2, Restroom and Store on floor 1, with a ramp on floor 1 next to a short flight of stairs.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
