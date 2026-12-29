/**
 * Garage door opener blink / diagnostic error codes.
 * Every meaning is sourced from manufacturer manuals or support pages.
 * Do not invent codes — if a pattern is unverified, leave it out.
 */

export const ERROR_CODES_PATH = "/opener-error-codes/";

export type OpenerBrandId = "liftmaster" | "genie" | "linear";

export type OpenerCodeSeverity = "diy" | "caution" | "pro";

export type OpenerErrorCode = {
  /** Stable id within a generation, e.g. "1-1" or "blinks-3". */
  id: string;
  /** Homeowner-facing pattern label. */
  pattern: string;
  /** Short search-friendly aliases (not shown as primary). */
  aliases?: string[];
  /** Manufacturer meaning (plain language, faithful to source). */
  meaning: string;
  /** Likely cause in plain language. */
  likelyCause: string;
  /** Safe checks a homeowner can try. */
  diyChecks: string[];
  /** Call-a-pro line when springs/cables/high-tension or board replacement. */
  callPro: string;
  severity: OpenerCodeSeverity;
};

export type OpenerCodeGeneration = {
  id: string;
  label: string;
  /** How to identify this generation on the opener. */
  identify: string;
  /** Note that codes differ by generation — shown on the page. */
  note: string;
  codes: OpenerErrorCode[];
};

export type OpenerBrand = {
  id: OpenerBrandId;
  slug: string;
  name: string;
  /** Family brands that share these codes. */
  alsoKnownAs: string[];
  short: string;
  seoBlurb: string;
  /** Primary manufacturer source URL(s) for the codes on this brand. */
  sources: Array<{ label: string; url: string }>;
  generations: OpenerCodeGeneration[];
};

const SPRING_PRO =
  "If the door feels heavy, crooked, or the spring looks broken, stop — springs and cables are under extreme tension. Call a trained garage door technician.";

const BOARD_PRO =
  "Logic-board or internal motor repairs are parts-level work. Request a quote from a local opener pro rather than guessing at boards online.";

/** Lead-in for codes that can indicate a stuck/damaged door — visual checks only after this. */
const STUCK_DOOR_SAFETY =
  "If the door is stuck, crooked, partly open, or may have spring or cable damage, keep clear — do not operate or release it, and call a trained technician.";

/**
 * LiftMaster / Chamberlain / Craftsman family.
 * Security+ 2.0/3.0 UP/DOWN codes: Chamberlain Group support article.
 * Learn-button LED (older AC): Chamberlain Group Learn LED article.
 */
const LIFTMASTER: OpenerBrand = {
  id: "liftmaster",
  slug: "liftmaster",
  name: "LiftMaster / Chamberlain / Craftsman",
  alsoKnownAs: ["LiftMaster", "Chamberlain", "Craftsman"],
  short: "Yellow or colored Learn button · UP/DOWN arrows or Learn LED",
  seoBlurb:
    "Count UP then DOWN arrow flashes on Security+ 2.0/3.0 units, or flashes next to the Learn button on older openers. Codes differ by generation.",
  sources: [
    {
      label: "Chamberlain Group — Security+ 2.0/3.0 UP/DOWN diagnostic codes",
      url: "https://support.chamberlaingroup.com/s/article/Garage-Door-Opener-Diagnostic-Codes",
    },
    {
      label: "Chamberlain Group — flashing LED next to the Learn button",
      url: "https://support.chamberlaingroup.com/s/article/What-does-the-flashing-LED-next-to-the-learn-button-mean-1484145519298",
    },
  ],
  generations: [
    {
      id: "security_plus_2",
      label: "Security+ 2.0 / 3.0 (UP and DOWN arrows)",
      identify:
        "Yellow round Learn button (Security+ 2.0) or white round Learn button (Security+ 3.0), plus UP and DOWN adjustment arrows on the motor unit.",
      note:
        "Count UP flashes, then DOWN flashes, then wait for the pattern to repeat. Example: 1 UP + 5 DOWN = code 1-5. Security+ 2.0 and 3.0 use the same diagnostic codes per Chamberlain Group. Older Learn-LED openers use a different chart.",
      codes: [
        {
          id: "1-1",
          pattern: "1 UP, 1 DOWN",
          aliases: ["1-1", "one up one down", "sensors"],
          meaning:
            "Safety sensors blocked, misaligned, disconnected, or a wire break — the opener cannot close normally.",
          likelyCause:
            "Something in the photo-eye beam, misaligned sensors, loose/disconnected sensor wires, or sensors that cannot communicate with the opener.",
          diyChecks: [
            "Clear people, pets, boxes, and tools from the door path between the two floor-level sensors.",
            "Check both sensor lights: aim them at each other until the receiving light stays steady (not flickering).",
            "Confirm sensor wires are seated at the opener terminals.",
            "On many models the work lights may flash about 10 times when sensors stop a close — that is a symptom of the sensor problem, not a separate code.",
          ],
          callPro:
            "If sensors still will not stay steady after cleaning and aiming, or you are not comfortable checking wiring, call an opener technician.",
          severity: "diy",
        },
        {
          id: "1-2",
          pattern: "1 UP, 2 DOWN",
          aliases: ["1-2", "sensor short", "wires reversed"],
          meaning:
            "Safety sensor wires are reversed or shorted — the door will not close normally.",
          likelyCause:
            "Crossed white / black-striped sensor wires, a staple through the wire, or a short in the sensor circuit.",
          diyChecks: [
            "Confirm white sensor wires land on the white terminal and black-striped wires on the grey/black terminal (per your manual).",
            "Inspect along the wire run for staples, nails, cuts, or pinched insulation.",
            "Correct crossed wires and remove anything pinching the cable.",
          ],
          callPro:
            "If wiring looks damaged inside the wall or you are unsure about terminals, stop and call a pro — do not cut into finished walls blindly.",
          severity: "caution",
        },
        {
          id: "1-5",
          pattern: "1 UP, 5 DOWN",
          aliases: ["1-5", "rpm not detected", "hums", "clicks"],
          meaning:
            "RPM not detected — the opener did not sense the motor spinning right after a command.",
          likelyCause:
            "Mechanical stoppage (binding door, broken spring, lock engaged), trolley/rail issue, or an internal motor/travel-module problem — not automatically a failed motor.",
          diyChecks: [
            STUCK_DOOR_SAFETY,
            "From a safe distance: listen for a hum/click with no movement vs a few inches of travel.",
            "From a safe distance: look for a broken spring gap, a loose or frayed cable, a door off its track, or an engaged manual lock — do not force the door.",
          ],
          callPro: SPRING_PRO,
          severity: "pro",
        },
        {
          id: "1-6",
          pattern: "1 UP, 6 DOWN",
          aliases: ["1-6", "unexpected movement", "coasting"],
          meaning:
            "Unexpected door movement — the opener detected the door moving without a command (often drifting down after opening).",
          likelyCause:
            "Unbalanced door / weak or broken spring, or (on jackshaft units) manual movement while the emergency release is disconnected.",
          diyChecks: [
            "Do not try to “catch” a drifting door with the opener repeatedly.",
            "On a jackshaft (wall-mount) opener, confirm the emergency release is re-engaged if you moved the door by hand.",
          ],
          callPro: SPRING_PRO,
          severity: "pro",
        },
        {
          id: "2-x",
          pattern: "2 UP, 1–5 DOWN",
          aliases: ["2-1", "2-2", "2-3", "2-4", "2-5", "logic board"],
          meaning:
            "Logic board component failure — the opener detected a problem with an internal electronic component.",
          likelyCause: "Fault on the receiver / logic board inside the motor unit.",
          diyChecks: [
            "Power-cycle once: disconnect any battery backup, unplug the opener for about 5 seconds, plug it back in, reconnect the battery, then test from the wall control.",
          ],
          callPro: BOARD_PRO,
          severity: "pro",
        },
        {
          id: "3-5",
          pattern: "3 UP, 5 DOWN",
          aliases: ["3-5", "cable tension", "jackshaft"],
          meaning:
            "Cable tension monitor fault (wall-mount / jackshaft models such as 8500W / RJO70 family).",
          likelyCause:
            "Monitor disconnected, out of position, damaged, or detecting a loose garage door cable.",
          diyChecks: [
            "From the floor only: look for a cable that is obviously off the drum, frayed, or hanging slack — if you see that, stop using the door.",
            "Do not loosen, adjust, or remove cables, springs, pulleys, or brackets.",
          ],
          callPro:
            "Cable tension and cable repairs are high-tension work. Call a trained technician — do not DIY cables or springs.",
          severity: "pro",
        },
        {
          id: "4-1",
          pattern: "4 UP, 1 DOWN",
          aliases: ["4-1", "resistance closing"],
          meaning:
            "Resistance while closing — the opener sensed more resistance than expected during the close cycle.",
          likelyCause:
            "Obstruction in the path, binding rollers/hinges/tracks, or travel limits that need reprogramming after the door reaches the floor.",
          diyChecks: [
            "Clear trash cans, tools, and objects near the tracks and door path.",
            "Watch rollers and hinges for obvious binding; lubricate only as the manufacturer allows.",
            "Never adjust or loosen springs, cables, pulleys, or brackets yourself.",
          ],
          callPro: SPRING_PRO,
          severity: "caution",
        },
        {
          id: "4-2",
          pattern: "4 UP, 2 DOWN",
          aliases: ["4-2", "resistance opening"],
          meaning:
            "Resistance while opening — the door stops before fully open because the opener sensed unexpected resistance.",
          likelyCause: "Opening obstruction or an out-of-balance door.",
          diyChecks: [
            "Clear the path and tracks, then try again from the wall control.",
            "If it still stops early, do not keep forcing cycles — balance problems need a pro.",
          ],
          callPro: SPRING_PRO,
          severity: "pro",
        },
        {
          id: "4-3",
          pattern: "4 UP, 3 DOWN",
          aliases: ["4-3", "rpm lost closing"],
          meaning:
            "RPM lost while closing — motor speed dropped unexpectedly near the end of the close cycle.",
          likelyCause:
            "Obstruction/binding near the floor, or an internal travel/RPM sensing issue.",
          diyChecks: [
            "Clear the doorway and check for debris at the floor seal.",
            "Check rollers/hinges for visible wear or binding, then retest once.",
          ],
          callPro:
            "If the door still reverses near the floor after clearing the path, have a technician inspect travel/RPM components and door balance.",
          severity: "caution",
        },
        {
          id: "4-4",
          pattern: "4 UP, 4 DOWN",
          aliases: ["4-4", "rpm lost opening"],
          meaning:
            "RPM lost while opening — unexpected drop in motor speed while opening.",
          likelyCause:
            "Interference with door travel, binding hardware, or a balance/spring problem.",
          diyChecks: [
            STUCK_DOOR_SAFETY,
            "From a safe distance: look for binding tracks or rollers, a broken spring gap, a loose or frayed cable, or a door off its track — do not pull the emergency release or lift the door by hand.",
          ],
          callPro: SPRING_PRO,
          severity: "pro",
        },
        {
          id: "4-5",
          pattern: "4 UP, 5 DOWN",
          aliases: ["4-5", "travel module"],
          meaning:
            "Unrecognized travel module — the opener does not recognize the installed travel module (often after a parts swap).",
          likelyCause: "Incorrect or incompatible travel module for the model.",
          diyChecks: [
            "Note the model number on the motor-unit label for the technician.",
            "If a travel module was just replaced, confirm the part matches the owner’s manual for that model.",
          ],
          callPro: BOARD_PRO,
          severity: "pro",
        },
        {
          id: "5-5",
          pattern: "5 UP, 5 DOWN",
          aliases: ["5-5", "remote light", "unattended"],
          meaning:
            "Remote light required for unattended operation (selected wall-mount jackshaft models).",
          likelyCause:
            "myQ-compatible remote light missing, unplugged, or unpaired — schedules/app/TTC will not move the door unattended.",
          diyChecks: [
            "Confirm a compatible remote light is installed and plugged into a powered outlet.",
            "If opener memory was cleared, reprogram the remote light per the manual / myQ app.",
            "Or turn off schedules and automations in myQ if you will not use a remote light.",
          ],
          callPro:
            "Wall control and handheld remotes may still work. If you need jackshaft / myQ setup help, request an opener service visit.",
          severity: "diy",
        },
      ],
    },
    {
      id: "learn_led",
      label: "Older openers (LED next to Learn button)",
      identify:
        "No UP/DOWN arrows. A small diagnostic LED next to the Learn button flashes a count, pauses, then repeats. Common on many AC-powered LiftMaster / Chamberlain / Craftsman units before Security+ 2.0 arrow diagnostics.",
      note:
        "This chart is for the Learn-button LED flash count — not the UP/DOWN arrow codes. Codes 1, 2, and 4 are sensor-related; on many units the main light bulbs also flash about 10 times when the door will not close for a sensor reason (Chamberlain notes openers/logic boards made after 2022 may no longer flash the bulbs that way).",
      codes: [
        {
          id: "blinks-1",
          pattern: "1 flash, pause, repeat",
          aliases: ["1 blink", "blinking once", "one flash"],
          meaning:
            "Safety reversing sensor wire open — broken or disconnected wire to a sensor.",
          likelyCause: "Disconnected, cut, or loose sensor wire.",
          diyChecks: [
            "Check that both sensor indicator lights can glow; inspect wires at the sensors and at the opener for a loose end.",
            "Reseat connections; replace obviously cut low-voltage wire if you are comfortable doing so.",
          ],
          callPro:
            "If wires run inside walls or you cannot restore steady sensor lights, call a pro.",
          severity: "diy",
        },
        {
          id: "blinks-2",
          pattern: "2 flashes, pause, repeat",
          aliases: ["2 blinks", "blinking twice", "two flashes"],
          meaning:
            "Safety sensor wire shorted, or black/white sensor wires reversed.",
          likelyCause: "Staple through the wire, shorted insulation, or reversed polarity.",
          diyChecks: [
            "White wires to the white/#2 terminal; white/black wires to the grey/#3 terminal (per Chamberlain support).",
            "Look for staples pinching the wire; unplug the opener (and remove backup battery if present) before working at the motor terminals.",
          ],
          callPro:
            "If you are not comfortable with wiring, request opener service rather than risking a short.",
          severity: "caution",
        },
        {
          id: "blinks-3",
          pattern: "3 flashes, pause, repeat",
          aliases: ["3 blinks", "blinking 3 times", "three flashes"],
          meaning: "Door control related error — wall control LED/screen not lit or wiring shorted.",
          likelyCause: "Shorted door-control wire (often a staple) or a failed wall control.",
          diyChecks: [
            "Inspect the wall-control wire for staples or pinched insulation.",
            "Chamberlain notes shorting-wire tests for older controls do not apply the same way on Security+ 2.0 — if you have UP/DOWN arrows, use that chart instead.",
          ],
          callPro:
            "If the wall control stays dark after a visual wire check, have a technician test/replace the control or wiring.",
          severity: "caution",
        },
        {
          id: "blinks-4",
          pattern: "4 flashes, pause, repeat",
          aliases: ["4 blinks", "blinking 4 times", "four flashes"],
          meaning:
            "Safety sensors slightly misaligned — sending light steady, receiving light dim or flashing.",
          likelyCause: "Sensors not aimed at each other, dirty lens, or loose bracket/track.",
          diyChecks: [
            "Clean the lenses; loosen the receiving sensor wing nut; aim until the receiving light glows steadily; retighten.",
            "Confirm the door track is firmly secured so sensors do not drift.",
          ],
          callPro:
            "If alignment will not hold or brackets are bent, call a technician.",
          severity: "diy",
        },
        {
          id: "blinks-5",
          pattern: "5 flashes, pause, repeat",
          aliases: ["5 blinks", "blinking 5 times", "five flashes"],
          meaning:
            "No RPM detected in the first second of operation — typically a mechanical stoppage.",
          likelyCause:
            "Binding or unbalanced door, broken spring, engaged lock, trolley stuck, overheated motor, stripped gears, or related hardware — Chamberlain lists several mechanical paths under this code.",
          diyChecks: [
            "If the opener otherwise runs normally, unplug for about 5 seconds to clear the code once.",
            "From the floor: look for a broken spring or engaged manual lock — do not keep cycling a door that will not move.",
            "If the motor has been run repeatedly, allow a long cool-down per the manufacturer before retrying.",
          ],
          callPro: SPRING_PRO,
          severity: "pro",
        },
        {
          id: "blinks-6",
          pattern: "6 flashes, pause, repeat",
          aliases: ["6 blinks", "blinking 6 times", "six flashes"],
          meaning: "Motor circuit failure — replace the receiver logic board.",
          likelyCause:
            "Logic board / motor circuit fault (Chamberlain notes the motor itself rarely fails).",
          diyChecks: [
            "Confirm power at the outlet with a lamp. Beyond that, this is not a sensor-aiming fix.",
          ],
          callPro: BOARD_PRO,
          severity: "pro",
        },
      ],
    },
  ],
};

/**
 * Genie — Excelerator status LED and ChainLift/ReliaG/QuietLift powerhead LEDs.
 * Sources: Genie Company support/store troubleshooting pages (manufacturer).
 */
const GENIE: OpenerBrand = {
  id: "genie",
  slug: "genie",
  name: "Genie",
  alsoKnownAs: ["Genie"],
  short: "Excelerator status LED or ChainLift / ReliaG powerhead LEDs",
  seoBlurb:
    "Genie Excelerator screw-drive units blink a green status LED under the lens. Newer chain/belt models use red and green LEDs on the powerhead — different charts for different generations.",
  sources: [
    {
      label: "Genie — Excelerator series self-diagnostic troubleshooting",
      url: "https://store.geniecompany.com/pages/genie-excelerator-series-garage-door-opener-self-diagnostic-troubleshooting",
    },
    {
      label:
        "Genie — troubleshooting guide for models 1022 / 1024 / 1042 / 2022 / 2024 / 2042 / 2027",
      url: "https://store.geniecompany.com/pages/genie-garage-door-opener-troubleshooting-guide-for-models-1022-1024-1042-2022-2024-2042-2027",
    },
  ],
  generations: [
    {
      id: "excelerator",
      label: "Excelerator screw-drive (status LED)",
      identify:
        "Models such as H8000, ISD990/995/1000, PRO99, CMD9900. Green status LED under the lens cover blinks, pauses, then repeats.",
      note:
        "Genie says a normal power-up briefly turns the green LED on then off. If the LED stays on continuously, contact Genie service. This chart is not for Genie chain/belt models that use separate red/green powerhead LEDs.",
      codes: [
        {
          id: "blinks-1",
          pattern: "1 blink, pause, repeat",
          aliases: ["1 blink", "one blink"],
          meaning: "Motor drive board interrupt.",
          likelyCause:
            "Board/power glitch, or Genie’s automatic balance detection seeing an improperly balanced door, worn spring, or binding hardware.",
          diyChecks: [
            "Reset: unplug or disconnect power, wait 5 seconds, restore power, operate from the wall console.",
            "If it recurs, check door condition for binding — do not adjust springs yourself.",
          ],
          callPro: SPRING_PRO,
          severity: "pro",
        },
        {
          id: "blinks-2",
          pattern: "2 blinks, pause, repeat",
          aliases: ["2 blinks"],
          meaning: "Controller board interrupt.",
          likelyCause: "Controller board or ribbon-cable connection issue.",
          diyChecks: [
            "Power-cycle as above; if comfortable, confirm the ribbon cable between motor drive and controller boards is seated (power disconnected first).",
          ],
          callPro: BOARD_PRO,
          severity: "pro",
        },
        {
          id: "blinks-3",
          pattern: "3 blinks, pause, repeat",
          aliases: ["3 blinks"],
          meaning: "Opener overheated or over-cycled.",
          likelyCause: "Too many cycles in a short time; thermal protection.",
          diyChecks: [
            "Do not unplug. Wait about 10 minutes — Genie restores cycles at about 5 per 10 minutes of rest.",
          ],
          callPro:
            "If overheating repeats during normal use, the door may be binding or the unit needs service — request an opener quote.",
          severity: "diy",
        },
        {
          id: "blinks-4",
          pattern: "4 blinks, pause, repeat",
          aliases: ["4 blinks"],
          meaning: "Force settings incorrect.",
          likelyCause:
            "Force not set correctly (Genie notes force is not pre-set at the factory) or a door-condition problem.",
          diyChecks: [
            "Check door condition for binding before changing force.",
            "Adjust force only per the owner’s manual — never raise force to muscle through a broken spring.",
          ],
          callPro: SPRING_PRO,
          severity: "caution",
        },
        {
          id: "blinks-5",
          pattern: "5 blinks, pause, repeat",
          aliases: ["5 blinks", "safe-t-beam"],
          meaning: "Safe-T-Beam malfunction.",
          likelyCause: "Photo-eye system not installed/aligned/operational.",
          diyChecks: [
            STUCK_DOOR_SAFETY,
            "From a safe distance: clear people and pets from the doorway, then check whether Safe-T-Beam sensor lights are on and look for obvious lens misalignment — do not hold the wall button to force the door closed past the sensors.",
          ],
          callPro:
            "If sensors will not align or stay lit, schedule opener / sensor service.",
          severity: "diy",
        },
        {
          id: "blinks-6",
          pattern: "6 blinks, pause, repeat",
          aliases: ["6 blinks"],
          meaning: "Wall console does not work.",
          likelyCause: "Shorted, stapled, or pinched wall-console wiring or bad connections.",
          diyChecks: [
            "Inspect wall-console wiring for staples and pinched insulation; reseat connections at the powerhead and console.",
          ],
          callPro:
            "If wiring is damaged inside the wall, call a technician to repair or replace the console circuit.",
          severity: "caution",
        },
        {
          id: "blinks-7",
          pattern: "7 blinks, pause, repeat",
          aliases: ["7 blinks"],
          meaning: "Limit switches not working.",
          likelyCause: "Limit switch wiring shorted, pinched, or disconnected.",
          diyChecks: [
            "With power off, visually check limit-switch wire connections at the powerhead for obvious loose or pinched wires — do not force adjustments on a binding door.",
          ],
          callPro:
            "Limit and travel setup on screw-drive units is easy to get wrong — request professional service if you are unsure.",
          severity: "caution",
        },
        {
          id: "blinks-8",
          pattern: "8 blinks, pause, repeat",
          aliases: ["8 blinks", "vacation lock"],
          meaning: "Wall console is locked (vacation lock).",
          likelyCause: "Vacation locking switch on the wall control is in Lock mode.",
          diyChecks: ["Move the vacation lock switch to Unlock and retest."],
          callPro:
            "If the lock switch is broken or the console still will not unlock operation, replace/service the wall console.",
          severity: "diy",
        },
      ],
    },
    {
      id: "chain_belt_led",
      label: "ChainLift / ReliaG / QuietLift powerhead LEDs",
      identify:
        "Models such as 1022, 1024, 1042, 2022, 2024, 2027, 2042. Indicator LEDs on the bottom of the powerhead facing the floor. Both LEDs off = normal operation per Genie.",
      note:
        "Red and green LEDs report different issues. This chart is from Genie’s troubleshooting guide for those model numbers — not the Excelerator status-LED chart.",
      codes: [
        {
          id: "red-on",
          pattern: "Red LED continuous ON",
          aliases: ["red on", "red solid"],
          meaning: "Programming is incomplete.",
          likelyCause: "Limits and/or wireless devices not finished programming.",
          diyChecks: [
            "Complete limit and remote programming steps in the owner’s manual for your model.",
          ],
          callPro:
            "If programming will not stick, request an opener setup visit.",
          severity: "diy",
        },
        {
          id: "red-1",
          pattern: "Red LED — 1 blink, pause, repeat",
          aliases: ["red 1 blink"],
          meaning: "Transmitter has not been learned.",
          likelyCause: "Remote not programmed to the opener.",
          diyChecks: ["Program the remote per the owner’s manual."],
          callPro:
            "If remotes still fail after fresh batteries and programming, ask a tech to check the receiver.",
          severity: "diy",
        },
        {
          id: "green-1",
          pattern: "Green LED — 1 blink, pause, repeat",
          aliases: ["green 1 blink", "1 blink green"],
          meaning:
            "Limit programming incomplete, Safe-T-Beam obstruction while closing, and/or door obstruction while traveling.",
          likelyCause:
            "Unfinished limits, something in the sensor beam, or a door/spring obstruction.",
          diyChecks: [
            "Clear the doorway and sensor path.",
            "Finish limit programming if setup was never completed.",
            "If the door feels heavy or a spring looks broken, stop.",
          ],
          callPro: SPRING_PRO,
          severity: "caution",
        },
        {
          id: "green-2",
          pattern: "Green LED — 2 blinks, pause, repeat",
          aliases: ["green 2 blinks"],
          meaning:
            "UP limit may be incomplete, bad powerhead wiring/connection, sensors out of alignment, or continuous Safe-T-Beam obstruction.",
          likelyCause: "Wiring or Safe-T-Beam alignment/obstruction problem.",
          diyChecks: [
            "Set the UP limit if programming was incomplete.",
            "Check powerhead wiring connections; realign Safe-T-Beams; remove continuous obstructions.",
          ],
          callPro:
            "Damaged low-voltage wire runs or failed sensors need a technician.",
          severity: "caution",
        },
        {
          id: "green-3",
          pattern: "Green LED — 3 blinks, pause, repeat",
          aliases: ["green 3 blinks"],
          meaning: "Limits are set backwards.",
          likelyCause: "Open/close limits programmed in reverse.",
          diyChecks: [
            "Clear limits and reprogram per section 6 of the owner’s manual for your model.",
          ],
          callPro:
            "If reprogramming fails or the door binds during setup, stop and call a pro.",
          severity: "diy",
        },
        {
          id: "green-4",
          pattern: "Green LED — 4 blinks, pause, repeat",
          aliases: ["green 4 blinks"],
          meaning: "Wall button wire short, or wall button wires reversed.",
          likelyCause: "Stapled/shorted wall-control wire or reversed terminals.",
          diyChecks: [
            "Inspect for staples cutting insulation; correct reversed wires at the powerhead per the manual.",
          ],
          callPro:
            "Replace damaged wall-control wiring or the wall control if the short remains.",
          severity: "caution",
        },
        {
          id: "green-5",
          pattern: "Green LED — 5 blinks, pause, repeat",
          aliases: ["green 5 blinks"],
          meaning: "Chain or belt too tight, or a control system failure.",
          likelyCause: "Over-tight drive or internal control fault.",
          diyChecks: [
            "Check chain/belt tension only as the owner’s manual describes — do not overtighten.",
          ],
          callPro:
            "If tension is correct and the code remains, contact Genie service or a local opener technician.",
          severity: "caution",
        },
      ],
    },
  ],
};

/**
 * Linear LDCO Wi-Fi openers — flash/beep trouble codes from Linear manuals.
 */
const LINEAR: OpenerBrand = {
  id: "linear",
  slug: "linear",
  name: "Linear",
  alsoKnownAs: ["Linear", "Nortek Control"],
  short: "LDCO Wi-Fi openers — lamp flash / beep trouble codes",
  seoBlurb:
    "Linear LDCO 841/863 (and related) openers report flash/beep trouble codes from the motor unit. Count the flashes, then match the chart.",
  sources: [
    {
      label: "Linear LDCO 841/863 homeowner manual (flash/beep trouble codes)",
      url: "https://linear-solutions.com/wp-content/uploads/10028149-Rev-C-LDCO_841-863-Manual_WEB.pdf",
    },
  ],
  generations: [
    {
      id: "ldco",
      label: "LDCO 841 / 863 (and similar Wi-Fi rail openers)",
      identify:
        "Smart Wi-Fi Linear openers with flash/beep trouble codes listed in the LDCO homeowner manual troubleshooting table.",
      note:
        "Code 1 is not a fault (remote learned into memory). Codes differ from older Linear MVP red/green LED charts — use the LDCO table for these models.",
      codes: [
        {
          id: "flash-1",
          pattern: "1 flash / beep",
          aliases: ["1 flash", "one flash"],
          meaning: "No problem — a remote control entered into memory.",
          likelyCause: "Successful remote programming confirmation.",
          diyChecks: ["Add any additional remotes if needed; otherwise ignore."],
          callPro: "Not a failure code.",
          severity: "diy",
        },
        {
          id: "flash-2",
          pattern: "2 flashes / beeps",
          aliases: ["2 flashes", "two flashes"],
          meaning: "Door won’t operate — shorted wall station wires.",
          likelyCause:
            "Wall-station wires shorted, stapled, frayed, or both not connected to the terminals.",
          diyChecks: [
            "Confirm both wall-station wires are on the terminal screws.",
            "Remove staples compressing the wire; check for frayed insulation.",
          ],
          callPro:
            "Replace damaged wall-station wiring if the short remains.",
          severity: "caution",
        },
        {
          id: "flash-3",
          pattern: "3 flashes / beeps",
          aliases: ["3 flashes", "three flashes", "photo beam"],
          meaning: "Door won’t close — safety beam obstacle.",
          likelyCause: "Photo beam blocked or misaligned.",
          diyChecks: [
            "Clear obstacles; align the safety beams until indicators show a clear beam.",
          ],
          callPro:
            "If beams will not align or stay clear, schedule sensor service.",
          severity: "diy",
        },
        {
          id: "flash-4",
          pattern: "4 flashes / beeps",
          aliases: ["4 flashes", "force exceeded"],
          meaning:
            "Door reverses or won’t open/close — open or close force exceeded.",
          likelyCause: "Obstruction, binding door, or force settings that need adjustment.",
          diyChecks: [
            "Check for obstruction or binding.",
            "Adjust force only per the manual; never raise force to overcome a broken spring.",
          ],
          callPro: SPRING_PRO,
          severity: "pro",
        },
        {
          id: "flash-5",
          pattern: "5 flashes / beeps",
          aliases: ["5 flashes", "vacation mode"],
          meaning:
            "Door won’t open from remote — remote activated while in vacation mode.",
          likelyCause: "Vacation mode still on at the wall station.",
          diyChecks: [
            "Use the vacation mode switch on the wall station to exit vacation mode, then retest the remote.",
          ],
          callPro:
            "If vacation mode will not clear, the wall station may need replacement.",
          severity: "diy",
        },
        {
          id: "flash-6",
          pattern: "6 flashes / beeps",
          aliases: ["6 flashes", "limit error"],
          meaning: "Limit error — down and up limits set too close together.",
          likelyCause: "Travel limits programmed too close to each other.",
          diyChecks: ["Re-set open and close limits per the manual."],
          callPro:
            "If the error returns after resetting limits, contact a qualified garage door professional (per Linear’s manual).",
          severity: "caution",
        },
        {
          id: "flash-7",
          pattern: "7 flashes / beeps",
          aliases: ["7 flashes", "encoder"],
          meaning:
            "Door reverses or won’t open/close — encoder has detected an error.",
          likelyCause: "Obstruction/binding or encoder fault.",
          diyChecks: [
            "Check for obstruction or binding of the garage door once — do not keep forcing cycles.",
          ],
          callPro:
            "If the error occurs again, Linear directs you to a qualified garage door professional.",
          severity: "pro",
        },
      ],
    },
  ],
};

export const OPENER_ERROR_BRANDS: OpenerBrand[] = [LIFTMASTER, GENIE, LINEAR];

export function getOpenerBrand(slug: string): OpenerBrand | undefined {
  return OPENER_ERROR_BRANDS.find((b) => b.slug === slug);
}

export function getOpenerBrandGeneration(
  brand: OpenerBrand,
  generationId: string,
): OpenerCodeGeneration | undefined {
  return brand.generations.find((g) => g.id === generationId);
}

export function getOpenerErrorCode(
  brand: OpenerBrand,
  generationId: string,
  codeId: string,
): OpenerErrorCode | undefined {
  const generation = getOpenerBrandGeneration(brand, generationId);
  return generation?.codes.find((c) => c.id === codeId);
}

export function openerErrorCodesPath(brandSlug?: string): string {
  if (!brandSlug) return ERROR_CODES_PATH;
  return `${ERROR_CODES_PATH}${brandSlug}/`;
}

export function isOpenerBrandSlug(value: string): value is OpenerBrandId {
  return OPENER_ERROR_BRANDS.some((b) => b.slug === value);
}
