# BLACKLINE — design contract

## Genre

Turn-based tactical puzzle with a light roguelite spine. Not a rhythm game, not an arcade
shooter, not music-driven, not timed. Nothing moves unless you end the turn.

You are a maintenance probe inside a decommissioned relay vault. Each sector is a 6x6 or 7x7
tile room. Collect every data core, then reach the open gate. patrolling sentinels sweep
straight-line beams, hunter drones close one tile a turn, turrets fire on alternating turns.
Every hazard is fully deterministic and fully telegraphed, so the puzzle is route planning and
action-point economy, never reaction speed.

## Core loop (about 40 seconds per turn, 3-6 minutes per sector)

1. Read the room. The overlay already shows every tile that will burn you at end of turn.
2. Spend 3 AP: tap a lit tile to step (1 AP), tap two tiles away in a line to dash (2 AP),
   tap a creature next to you to pulse-stun it (2 AP). Or press END TURN.
3. World phase resolves in fixed order: stun ticks, drones step, sentinels step along their
   rail, beams and turret lines fire, hits apply.
4. All cores taken and standing on the gate = sector clear -> pick 1 of 3 uplink mods.
5. Five sectors, then the run report writes to the boards.

## Why it is readable in 30 seconds

The danger overlay is not a hint, it is the rule. The game runs the real end-of-turn world
phase for each candidate tile and paints the tiles that would cost integrity. If a tile is not
hatched, standing there at end of turn is safe. Trust the picture, learn the economy.

## Difficulty: generous by numbers

| knob | value | why |
|---|---|---|
| AP per turn | 3 (mod raises to 4) | one step is always free of the danger you can see |
| Move / Dash / Pulse cost | 1 / 2 / 2 AP | dash is a shortcut, never the only answer |
| Pulse radius | 1 tile (Manhattan), +1 with the WIDE PULSE mod | you have to choose to stand next to danger |
| Integrity (hull) | 5 base (+1 with ARMOUR PLATE) | a 5-turn mistake budget before any consequence |
| Hull repair | +1 between sectors, capped at max | a clear is a breather, not a bleed |
| Hit cap per turn | 1 | no single turn can cascade into death |
| Rewinds per sector | 2 (+1 with SPARE CIRCUIT), undo the whole turn incl. world | the puzzle invites experimenting |
| Pulse charges per sector | 3 (+2 with WIDE PULSE), stun lasts 2 world phases | an active "get me out of that" button |
| Sector loss | hull 0 -> sector regenerates at 5 hull, -250 score, max 2 retries per run | the run never ends on 3 mistakes |
| Run end | 15 hazard events absorbed at minimum (5 hull x 3 attempts) | plus repairs, rewinds and the shield mod |
| Sector 1 | 6x6, 1 sentinel, rail length 2, beam range 2, 2 cores, 4 walls, par 9 turns | winnable on first sight |
| Sector 2 | 6x6, 2 sentinels, range 2, rail 3, 2 cores, 5 walls, par 11 | teaches two overlapping sweeps |
| Sector 3 | 7x7, 2 sentinels range 3, 1 drone, 3 cores, 7 walls, par 14 | introduces the chaser |
| Sector 4 | 7x7, 3 sentinels, 1 drone, 1 turret, 3 cores, 8 walls, par 16 | parity becomes a resource |
| Sector 5 | 7x7, 3 sentinels rail 4, 2 drones, 2 turrets, 4 cores, 9 walls, par 19 | the ramp inside the run, not in the menu |
| Drone aggro radius | 5 tiles (Manhattan) | a drone that cannot see you cannot kill you |
| Damage per hit | 1 | linear, always telegraphed |

Difficulty rises inside a run by adding hazards, never by shrinking the mistake budget. Sector
size is capped at 7 columns so a tile stays >= 44 CSS px on a 360 px phone.

## Scoring and ranks

`sector = round((120 + 60 per core + 50 x max(0, par - turns) + 40 x hull left - 70 per hit taken
+ 100 if the sector was untouched + 60 x sector index) x run multiplier)`. Taking an uplink mod pays
+100 and BONUS RELAY adds +15% to the multiplier for the rest of the run; skipping the reward instead
pays +120, so refusing a mod is never a punishment. A sector retry costs -250 and is clamped at 0.

The per-hit term exists because hull repairs between sectors: without it a careless run and a careful
run scored within 300 points of each other, and the ladder stopped meaning anything.

Eight ranks, named in both languages: INTERN/STAJYER 0, COURIER/KURYE 600, SAFECRACK/KASA FARESİ
1200, RUNNER/KOŞUCU 2000, SPECTRE/HAYALET 2900, OPERATIVE/ÖZEL GÖREVLİ 3800, ARCHITECT/MİMAR 4800,
BLACKLINE/KARA HAT 6000. Measured with the harness bots on this build: a careless player who
ignores the overlay and burns rewinds finishes between 650 and 1520 depending on the roll (tier
1-3), a careful bot clears four sectors at 4691 (OPERATIVE, tier 5). The first four thresholds are
therefore reachable by accident; 4800 and 6000 need a clean deep run, and the top is a wall, not
decoration.

## Art direction: hi-vis industrial signage (deliberately not the catalogue)

Concrete and structure black, three flat signal inks, hard 2 px rules, zero border radius, no
glow, no gradient wash, no serif, no lamp. The catalogue is warm, dim, round and quiet. This is
bright, flat, square and loud like a worksafe placard.

    --ground  #E4E6E1  pale concrete field
    --panel   #F2F3F0  signage panel
    --ink     #14171A  structure black, all text and rules
    --dim     #5B6469  secondary text (4.9:1 on panel)
    --rule    #C1C5BE  tile grout, table rules
    --acid    #C7F514  hi-vis: player, active state, primary action
    --blue    #1B47F5  ultramarine: cores, gate, informational
    --siren   #E5260F  signal red: hazards, damage, destructive actions

Type is the system grotesque stack, uppercase, `letter-spacing .14em` on labels. Everything on
the canvas is drawn with rects, lines and hatching; there is no image, font or network asset.

## Persistence

One key, `blackline-v1`, holds nickname (max 14 chars), language, mute, boards, drill history
and the tutorial flag. No account, no upload, no analytics, no cookie, and the UI says so.
Drill (practice) runs are stored in a separate bucket and never appear on the ranked boards.

## Controls

Touch: tap a tile. Desktop: arrows or WASD step, Shift+arrow dashes, Space ends the turn,
Q pulses, R rewinds, 1/2/3 pick an uplink mod, B boards, H this card, L language, M sound,
V reduced motion, Escape walks back. Every tappable control is >= 44 x 44 px on a coarse pointer.
