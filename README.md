# BLACKLINE

**Turn-based tactical puzzle in one HTML file. No reaction speed, no build, no network.**

![Play now](https://img.shields.io/badge/play-live%20demo-C7F514?style=flat-square)
![Dependencies](https://img.shields.io/badge/dependencies-0-1B47F5?style=flat-square)
![License MIT](https://img.shields.io/badge/license-MIT-14171A?style=flat-square)
![Language EN·TR](https://img.shields.io/badge/language-EN%20%C2%B7%20TR-E5260F?style=flat-square)

You are a maintenance probe inside a decommissioned relay vault. Five sectors, each a 6×6 or 7×7
tile room. Take every data core, then stand on the gate. Sentinels sweep straight-line beams,
hunter drones close one tile a turn, turrets fire on alternating turns.

Nothing moves until you end the turn. Every hazard is deterministic and every one of them is
already painted on the floor before you commit — so the puzzle is route planning and action-point
economy, never how fast you can tap.

![Sector 5 of a seeded run: a 7x7 vault with four cores, hunter drones and turrets, the danger overlay hatched across the tiles that would burn the probe](docs/blackline-vault4-s5.png)

> **Türkçe:** Sıra tabanlı taktik bulmaca. Hiçbir şey turu bitirene kadar kıpırdamaz. Her tehlike
> önceden zemine çizilir; yani mesele refleks değil, yol planı ve eylem puanı ekonomisi. Oyunun
> tamamı tek `index.html`, çevrimdışı çalışır. Arayüzde **EN / TR** düğmesi var.

---

## ▶ Quick start

No `npm install`, no bundler, no framework, no asset folder. The file is the product.

```bash
curl -O https://raw.githubusercontent.com/engincanklmci/blackline/main/index.html
open index.html
```

Or clone it if you want the screenshots and the licence next to it:

```bash
git clone https://github.com/engincanklmci/blackline.git
cd blackline
python3 -m http.server 8000
```

Then open <http://127.0.0.1:8000>. Double-clicking `index.html` works just as well — the game never
makes a network request.

## 🎮 How it plays

**The danger overlay is not a hint, it is the rule.** Before you move, the game runs the real
end-of-turn world phase for every tile you could stand on and hatches the ones that would cost
integrity. If a tile is not hatched, ending your turn there is safe. Trust the picture.

Each turn you have **3 action points**:

| Action | Cost | Note |
| --- | --- | --- |
| Step to a lit neighbour | 1 AP | always affordable, even in the worst spot |
| Dash two tiles in a line | 2 AP | a shortcut, never the only answer |
| Pulse-stun an adjacent unit | 2 AP | freezes it for 2 world phases, 3 charges a sector |
| End turn | — | world resolves in a fixed order |

The world phase always resolves in the same order — stun ticks, drones step, sentinels walk their
rails, beams and turret lines fire, hits apply — so a solution you have worked out stays correct
when you replay it.

**Five sectors, then a report.** Clear a sector and you pick one of three uplink mods; five sectors
deep, the run writes itself to the boards.

### The mistake budget is deliberately wide

Difficulty is supposed to rise inside a run by adding hazards, never by shrinking how much you are
allowed to get wrong:

- **5 hull**, and a sector clear repairs 1 back.
- **1 hit per turn, maximum.** No single turn can cascade into death.
- **2 rewinds a sector** that undo the whole turn, world phase included.
- **Losing a sector does not end the run.** Hull 0 regenerates the room at full hull for −250, up
  to twice a run, and the layout comes from the same seed — the route you worked out is still right,
  only the timing slipped.
- A run therefore absorbs **at least 15 hazard events** before it can end, plus repairs, rewinds and
  the shield mod.

### Seven uplink mods

Second Wind (+1 AP a turn), Light Step (dash costs 1), Armour Plate (+1 max hull and an instant
repair), Wide Pulse (+2 charges, +1 range), Spare Circuit (+1 rewind a sector), Bonus Relay (+15%
score for the rest of the run), Halo Shield (the first hit in each sector is ignored).

Taking a mod pays +100; **skipping it pays +120**, so declining a reward is never punished.

### Six boards, and one of them is fair

A run uses **today's seed**, so the Daily board compares like with like — and the seed is printed on
the menu, so you can hand a friend the exact room you died in. There is also Best, Deepest, Fastest,
Per-seed and a Drill bucket. **Drill runs never touch the ranked boards.**

### Eight ranks

| Score from | Rank | Türkçe |
| --- | --- | --- |
| 0 | Intern | Stajyer |
| 600 | Courier | Kurye |
| 1 200 | Safecrack | Kasa faresi |
| 2 000 | Runner | Koşucu |
| 2 900 | Spectre | Hayalet |
| 3 800 | Operative | Özel görevli |
| 4 800 | Architect | Mimar |
| 6 000 | Blackline | Kara hat |

Both thresholds at the top are real walls. Measured on this build with the harness bots: a bot that
ignores the overlay and burns its rewinds finishes between **650 and 1,520 — Courier to Safecrack**
depending on the roll, while a bot that plays carefully reaches **4,691 — Operative**. Three to four
ranks of headroom between sloppiness and care, which is the whole point of scoring.

### Controls

| Input | Action |
| --- | --- |
| tap a tile / <kbd>↑↓←→</kbd> <kbd>WASD</kbd> | step |
| <kbd>Shift</kbd> + direction | dash |
| <kbd>Space</kbd> | end turn |
| <kbd>Q</kbd> | pulse |
| <kbd>R</kbd> | rewind the turn |
| <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> | pick an uplink mod |
| <kbd>B</kbd> boards · <kbd>H</kbd> how-to · <kbd>Esc</kbd> back | |
| <kbd>L</kbd> / EN | switch English ⇄ Türkçe |
| <kbd>M</kbd> mute · <kbd>V</kbd> reduced motion | |

## 🧠 What is actually going on inside

**One authoritative world step.** `nextFrame(dry, apply)` is the only place the world advances. The
danger overlay calls it with `dry=true` for every candidate tile, and the real end-turn calls it with
`apply=true`. Because both paths run the same function, the picture cannot lie to you — the overlay
and the outcome are the same code.

**Seeded generation.** A sector is built from one 32-bit seed through `mulberry32`: wall count and
placement, sentinel rails, drone spawns, turret lines, core positions, par. The same seed always
produces the same room, which is what makes the Daily board and the printed per-run seed mean
anything. Generation is rejection-looped until the room is solvable and every core is reachable.

**Rewind is a snapshot, not an undo stack.** A turn start captures turn, AP, hull, hits and probe
position; rewind restores that object wholesale, so the world phase is unwound too and no state can
leak across the boundary.

**Rendering.** One `<canvas>`, everything drawn from rects, lines and hatch patterns. No sprites, no
image files, no font files. The tile grid, the hatching, the unit glyphs and the hazard stripes are
all generated geometry.

**Audio.** Nothing is loaded. Every cue is synthesised at runtime through `AudioContext` — the
harness counts the nodes it actually creates (`createOscillator` 8, `createGain` 14, `createBuffer` 6,
`createBufferSource` 6, `createBiquadFilter` 6) and asserts the clock is running.

**Art direction.** Hi-vis industrial signage: pale concrete, structure black, three flat signal inks,
hard 2 px rules, zero border radius, no glow, no gradient wash, no serif. Deliberately the opposite
of everything else in this catalogue.

## ⚙ Settings & saved data

One `localStorage` key, `blackline-v1`, holding nickname (14 characters max), language, mute, motion
preference, the six boards, drill history and the tutorial flag. No account, no upload, no analytics,
no cookie — and the menu says so out loud rather than burying it in a policy page. Clearing the
site's storage resets the game completely.

## ♿ Accessibility notes

- Fully keyboard playable; every pointer action has a key equivalent.
- The grid exposes an `aria-label` that changes with the language and describes what to do, not just
  what is there.
- Colour is never the only signal: hazards use hatching *and* red, cores use a diamond glyph *and*
  blue, the gate uses an open frame *and* ultramarine.
- `prefers-reduced-motion` is honoured on first load and toggleable in-game.
- Every tappable control holds a **44 px floor** on coarse pointers, asserted at ten viewports.
- Sector size is capped at 7 columns so a tile stays legible on a 320 px-wide phone.

## 🧪 Proof, not vibes

`tools/test-blackline.cjs` boots the shipped file in headless Chrome over CDP and asserts behaviour
rather than appearance:

```bash
node tools/test-blackline.cjs        # 946 assertions
ONLY=desktop node tools/test-blackline.cjs
SHOTS=1 node tools/test-blackline.cjs # writes PNGs to the temp shot dir
```

Latest run on this file (2026-12-19): **946 PASS / 0 FAIL, exit 0, 0 page exceptions.** What that actually covers:

- **Ten viewports** — 320×600, 360×740, 390×844, 412×915, 844×390, 740×360, 768×1024, 1024×768,
  1280×800, 1440×900 — each one checked for horizontal overflow on *every* screen (menu, play, tour,
  pause, help, board, sector-clear, sector-lost, mod pick, run report), with a 44 px floor on the
  smallest control.
- **The overlay is exact.** For each tested room the harness computes the true end-of-turn danger set
  and compares it against the hatched set the game painted. They must match tile for tile.
- **Determinism.** Two runs from one seed produce identical rooms and identical world states, and ten
  generated rooms are verified solvable with every core reachable.
- **Two bots, on purpose.** A sloppy bot that ignores the overlay and spends its rewinds still
  finishes a run (650–1,520 across rolls); a careful bot clears four sectors at 4,691. The gap between
  them is the difficulty contract being real rather than claimed.
- **Recovery.** A sector loss keeps score and mods, regenerates the same seed, refills AP, and the
  run ends only after the retry budget.
- **Localisation.** The EN/TR swap is asserted on the HUD, the boards and the rank names, not just the
  buttons.
- **Purity.** Zero network requests, zero external assets, one storage key, a live audio graph.

## 🗂 Repo layout

```
blackline/
├── index.html        the entire game (markup + CSS + JS, 2,046 lines / 104,797 bytes / 32,105 gzipped)
├── DESIGN.md         the design contract: every tuning knob and why it is that number
├── docs/             screenshots used by this README
├── tools/            the headless-Chrome assertion harness
└── LICENSE           MIT
```

## 🛣 Roadmap

- [ ] A sixth sector tier with a hazard that moves differently from all three current units
- [ ] An editor that exports a room as a short seed string, so puzzles can be shared as text
- [ ] Gamepad support for TV-sized play
- [ ] A third language (the dictionary is flat, so it is a copy-paste job)

Found a rough edge? [Open an issue](https://github.com/engincanklmci/blackline/issues). If you fork
it and ship something better, tell me — I would genuinely like to play it.

## Related work

- [**Cafe Rush**](https://github.com/engincanklmci/cafe-rush) — the cozy one-button cafe arcade this is the deliberate opposite of
- [**KEYRING**](https://github.com/engincanklmci/keyring) — a piano you play by tapping a ring
- [**TIDEMARK**](https://github.com/engincanklmci/tidemark) — two hands, six lanes, one mark
- [**LAMPLIGHT**](https://github.com/engincanklmci/lamplight) — the one-button ring game the studio started with
- [**gitfit**](https://github.com/engincanklmci/gitfit) — a zero-dependency CLI that audits a GitHub profile
- [**readmefit**](https://github.com/engincanklmci/readmefit) — scores a README out of 100 and ranks the fixes
- [**engincanklmci.github.io**](https://engincanklmci.github.io) — the bilingual portfolio

---

<details>
<summary><b>Türkçe — tam tanıtım</b></summary>

**BLACKLINE** sıra tabanlı bir taktik bulmaca; tek bir `index.html` dosyasında, çevrimdışı çalışıyor.
Terkedilmiş bir aktarım kasasında bakım sondajısın. Beş sektör, her biri 6×6 ya da 7×7 karelik oda.
Tüm veri çekirdeklerini topla, sonra kapının üstüne çık.

Tur bitirene kadar hiçbir şey kıpırdamaz. Nöbetçiler düz hatta tarama yapar, avcı dronlar turda bir
kare yaklaşır, kuleler dönüşümlü ateş eder. Refleks yok, yol planı var.

Kareler **3 eylem puanı** harcar: yan kareye bas (1), düz çizgide iki kare uzağa dash at (2),
yanındaki birimi darbeyle dondur (2). Tehlike katmanı bir ipucu değil, kuralın kendisi — oyun turu
bitirdiğinde gerçekten neler olacağını her aday kare için çalıştırıp yakacak kareleri tarayla boyar.
Tarama yoksa o kare güvenlidir.

Hata bütçesi bilinçli olarak geniş: 5 gövde, turda en fazla 1 vuruş, sektör başına 2 geri alma, ve
sektör kaybetmek koşuyu bitirmez — oda aynı tohumdan, tam gövdeyle yeniden üretilir. Sektör
temizledikçe üç yükseltmeden birini seçersin; ödülü geçmek cezalandırmaz, daha çok puan verir.

Günlük tablo adil olsun diye koşu günün tohumunu kullanır; tohum menüde yazar, yani öndüğün odayı
bir arkadaşına aynen gönderebilirsin. Prova koşuları sıralama tablolarına hiç yazılmaz.

Arayüz ingilizce ve türkçe; **EN** düğmesi ya da <kbd>L</kbd> ile anında değişir. Skorun, rütben ve
tercihlerin yalnızca cihazında, tek bir `localStorage` anahtarında tutulur — hiçbir veri dışarı gitmez.

</details>

## License

MIT — use it, fork it, ship it. Attribution is appreciated but not required.
