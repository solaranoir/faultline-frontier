# Mission artwork brief (Phase 7.2, #71)

This brief is self-contained. Give it to an image-generation agent together with the hero image (`docs/design/phase2/assets/hero/expedition-desktop.webp`), and work **one family at a time** (section 6). It expands the kit's [ART-DIRECTION](phase2/docs/ART-DIRECTION.md), which stays the source of the one-line concepts.

## 1. What the art is for

Faultline Frontier is a course in keeping backend services reliable, told as a space-western frontier: relay stations instead of servers, depots instead of queues, marshals instead of locks. Each lesson gets one portrait illustration. It appears:

- on lesson cards on the home page, **88–160 px wide** (most of the time it is seen this small);
- at up to 600×800 in the lesson's header (7.3).

The picture sets the mood and hints at the lesson's idea. It is decorative: the lesson title is always shown next to it, so the image never has to explain itself.

## 2. Style (match the hero)

- **Frontier Modernism:** mid-century space-western poster art. Screen-print look: flat shapes in a few colours, visible but restrained grain and halftone, slight registration texture. Strong, simple silhouettes.
- **Palette:** the hero's colours, which are also the site's:

  | Role | Colour |
  |---|---|
  | Night sky, deep shadow | night blue `#11191F`, deep teal `#17696B` |
  | Light sky, accents | teal `#54BDB4` |
  | Sun, moon, lamps, highlights | amber `#E9A33C`, gold `#F5BD69` |
  | Rock, earth, danger | rust `#C65332`, sunset `#D65A3A` |
  | Paper, sand, light surfaces | sand `#F9E8D3` |

  Use four or five of these per image. No other hues, no gradients beyond simple banding.
- **World:** desert mesas, Joshua trees and yucca, radio dishes and lattice towers, adobe and timber outposts, telegraph lines, a large moon or a ringed planet, stars. Space-age equipment built from frontier materials (brass, timber, canvas, rivets).
- **Not:** photographic, 3D-rendered, glossy, anime or cartoon; not imitating any named artist, studio or existing franchise.

## 3. Rules for every image

1. **Format:** 3:4 portrait, **600×800 px minimum** master (1200×1600 preferred).
2. **No text of any kind:** no letters, numbers, signs, labels, logos or readable UI. Clocks have tick marks, never numerals. Screens show shapes or lines, never words.
3. **One focal subject** with a clear silhouette, inside the **central 80%** of the frame (cards may crop the edges). It must still read at **120 px wide**: test by shrinking it.
4. **Simple background:** sky and two or three landform bands at most.
5. **People:** mostly none. The place and its equipment tell the story. Small distant figures (riders, a marshal, a worker) are fine when the concept needs them. **The cowgirl engineer and her spaniel from the hero are not routine in lesson art,** but they may appear when it genuinely fits the lesson. Use them sparingly, so they stay special.
6. **Every image is original.** No stock, no traced references, no real brands or places.

## 4. The six families (shared settings)

Each lesson belongs to a family. Images in a family share a setting, a lighting scheme and recurring equipment, so a row of cards reads as one place. Reuse the landmarks: the same tower or depot can appear from a new angle.

| Family | Setting | Recurring landmarks and equipment | Light and palette lean | Themes it carries |
|---|---|---|---|---|
| **Breaker Ridge** | A high mesa ridge strung with power and signal lines between relay stations. Weather rolls in. | Lattice relay towers, big knife-switch breaker boxes, insulators, cable spans, lightning | Storm teal sky, amber lightning, rust ridges | Overload, breakers, retries, backpressure, limits |
| **Phantom Flats** | A pale salt flat with a ledger office, storage silos and telegraph posts; heat haze makes things double. | Ledger office with a big ledger book, storage silos or towers, dispatch carts, translucent "ghost" duplicates | Bleached sand, teal shadows, ghost outlines in pale teal | Data, writes, duplicates, consistency, transactions |
| **Deadlock Canyon** | A narrow slot canyon where trails cross at gates and claim posts. | Station clocks (no numerals), toll gates and padlocks, claim stakes, two trails crossing | Rust canyon walls, a strip of amber sky, hard shadows | Time, locks, leases, races, deadlines |
| **Signal Basin** | A wide basin at night under the moon, with the radio dish from the hero and a message depot. | Radio dishes, a message depot with crates and pigeonholes, lantern signals, telegraph wires | Night blue and teal, amber lanterns and moon | Messages, queues, ordering, offsets, delivery |
| **Last Outpost** | A lone lookout on the edge of the map, full of instruments. | Lookout tower, surveying theodolite, gauges and dials, a monitor glowing on a desk | Dusk: sunset rust to teal, warm interior glow | Observability, monitoring, testing assumptions |
| **Forge** | A frontier workshop and forge where tools are made. | Anvil and forge fire, workbenches, hand tools, brass instruments | Warm amber interior, night teal through the doorway | Python craft: concurrency tools and the language |

**Category fallbacks:** `distributed-systems` can reuse the Breaker Ridge setting, and `python` the Forge setting.

## 5. The missions

Each line gives the lesson title (for context only; never put it in the image) and the picture to make.

### Breaker Ridge

| Slug | Lesson | Picture |
|---|---|---|
| `circuit-breaker-recovery` | Circuit Breaker Recovery | A huge knife-switch breaker on a ridge-top relay post, thrown open, with a spark arcing; the line beyond it dark, the town behind still lit. |
| `graceful-degradation` | Fail Closed or Degrade Gracefully? | A small outpost cut off from the main line, running on a backup radio and a single lamp, still glowing while the ridge behind is dark. |
| `distributed-systems-failure-recovery-01` | When Everything Works Until It Doesn't | A chain of relay towers along the ridge under a gathering storm; one tower struck by lightning. |
| `backpressure-and-failures` | Accepting Work Isn't Finishing It | A long queue of cargo wagons backed up at a relay gate that lets only one through. |
| `retries-and-shutdown` | The Success Nobody Heard About | A relay hut at night: a radio handset off its hook, unanswered, beside a large shutdown lever being pulled down. |
| `tail-latency-and-isolation` | Slow Is Not Down | Several parallel cable runs between two towers, each with its own bulkhead post; one line sagging and slow, the others taut. |
| `controlling-downstream-work` | Don't Multiply the Damage | Many thin signal lines converging into one thick cable at a junction box (coalescing). |
| `recovery-stampede` | The Half-Open Stampede | A herd of cattle stampeding toward a relay station whose gate is only half open. |
| `cache-creek` | The Stampede at Cache Creek | A crowd of riders converging on a small supply depot beside a creek, all at once. |
| `noisy-neighbor` | The Noisy Neighbor | One shared relay tower overloaded with cables, one heavy line dominating; small lines squeezed at the edges. |
| `adaptive-limits` | Measured Reactions | A big brass relay dial with a moving needle and a limit marker, mounted on a ridge-top post. |
| `backpressure-and-queues` | The Bottleneck Trail: Backpressure and Bounded Queues | A line of wagons queued along a ridge trail under a storm, waiting for one gate tower that lets them through one at a time. |

### Phantom Flats

| Slug | Lesson | Picture |
|---|---|---|
| `duplicate-writes` | Duplicate Writes: The Phantom POST | A telegraph key sending one message, with a translucent ghost copy of the same message drifting beside it. |
| `service-boundaries` | Correct at the Boundary | Two service gates facing each other across the flat, with an open ledger on a stand between them. |
| `outbox-and-replay-safety` | Atomicity Has Boundaries | A ledger office with an outgoing dispatch box at its door, the sealed envelope and the ledger entry made together. |
| `sagas-and-clock-skew` | Recovery Is the Normal Path | A trail that loops back on itself (a compensating path), with two clocks on posts showing different times. |
| `replication-and-quorums` | Copies Have Obligations | Three storage towers on the flat, connected by lines, two lit in sync and one lagging dim. |
| `data-distribution-and-repair` | Redundancy Is Not Resilience | A ring of storage stations around a central survey point, a repair crew wagon at one of them. |
| `last-item` | The Last Item Problem | A single last supply crate on an otherwise empty platform, two hands reaching for it from opposite sides. |
| `phantom-commit` | The Phantom Commit | A receipt slip blowing away across the salt flat from an open telegraph office window. |
| `snapshot-smuggler` | The Snapshot Smuggler | A courier on horseback carrying a sealed archive chest across the flat at dusk. |
| `two-version-frontier` | The Two-Version Frontier | Old brass equipment and its new streamlined replacement standing side by side on the same workbench platform. |
| `read-after-write-consistency` | Word Travels Slow: Read-After-Write Consistency | A ledger in the near office with a fresh entry, and across the salt flat a distant twin office that hasn't received it yet. |
| `shipment-arrived-twice` | The Shipment That Arrived Twice | A supply wagon at the ledger office's loading dock, one solid crate unloaded and a translucent ghost copy of the same crate beside it. |

### Deadlock Canyon

| Slug | Lesson | Picture |
|---|---|---|
| `deadlines-and-concurrency` | Out of Time | A large station clock high on the canyon wall above two trails crossing below. |
| `expiring-claim` | The Expiring Claim | A claim stake with a blank ticket nailed to it, an hourglass beside it almost run out. |
| `stale-marshal` | The Stale Marshal | Two marshals' silhouettes at a single narrow gate, each reaching for its lock. |
| `cancellation-and-rollback` | No Taking It Back: Cancellation, Commit, and Rollback | An assay bank counter with a stamped, inked ledger page, and through the window a rider already walking away down the canyon. |
| `missing-supply-crate` | The Missing Supply Crate | A quartermaster's ledger open on a lectern at a canyon supply post, one row struck through twice, and an empty space on the shelf where the last crate stood. |
| `request-deadlines` | Out of Time: Racing the Deadline | A station clock just short of the hour on the canyon wall, and below it a rider urging a horse toward a gate that is swinging shut. |

### Signal Basin

| Slug | Lesson | Picture |
|---|---|---|
| `out-of-order` | The Out-of-Order Outpost | Signal packets (lantern-lit crates) arriving along a wire out of sequence, one overtaking another. |
| `overloaded-outpost` | The Overloaded Outpost | A message depot piled high with crates spilling out of its pigeonholes. |
| `poison-messages-and-shedding` | A Controlled Outcome for Every Message | One cracked, smoking message crate set apart in a fenced pen while others move on. |
| `vanishing-checkpoint` | The Vanishing Checkpoint | A checkpoint marker on the basin trail fading out, the trail behind it clear and the trail ahead uncertain. |
| `what-happened-vs-known` | What Happened vs What Is Known | Two clocks on the depot wall showing different times, and radio waves arriving late from a distant dish. |
| `async-iterators` | Signals on the Wind: Async Iterators and Streaming | A radio mast on the basin ridge with signal pulses arriving one at a time, and an operator's logbook open below them. |
| `silent-relay` | The Silent Relay | A telegraph relay tower on a mesa at night sending rings of signal into the sky, the faint early rings unanswered and the last one picked up by a distant dish. |

### Last Outpost

| Slug | Lesson | Picture |
|---|---|---|
| `green-dashboard` | The Green Dashboard Incident | A monitor in the lookout glowing calm green while, through the window, a long trail of waiting wagons stretches away. |
| `testing-assumptions` | Test the Assumptions | Test instruments (theodolite, gauges, probes) set up at a network split, measuring both sides of a broken line. |
| `fault-injection` | Controlled Demolition: Fault Injection | The lookout's instrument desk with one cable deliberately unplugged and laid on the desk, every gauge still lit and watching. |

### Forge

| Slug | Lesson | Picture |
|---|---|---|
| `taskgroup` | TaskGroup: The Posse Stays Together | A posse of riders setting out together in tight formation from the forge yard (small distant figures). |
| `to-thread` | to_thread: Don't Block the Trail | A worker at a separate workbench off to the side, doing slow heavy work, while the main trail stays clear. |
| `context-vars` | ContextVars: Trace the Outlaws | A trail through the workshop yard marked with small trace flags that follow each path. |
| `badge-without-bloodline` | A Badge Without a Bloodline | A star-shaped outline cut into a brass plate on the forge bench, with a plain iron star and an ornate brass star beside it that both fit the outline. |
| `concurrency-limits` | Hold Your Horses: Concurrency Limits | Three smiths each working an anvil in the forge, while more riders wait their turn behind a rope barrier in the yard. |
| `exception-groups` | When the Posse Falls Apart: ExceptionGroup and except* | Several riders' broken tack laid out together on the forge bench, each piece with its own tag. |
| `fractured-watch` | The Fractured Watch | Three timber watchtowers seen through the forge doorway at night, all lit at once, one tower's lamp cracked. |
| `yesterdays-weather` | Yesterday's Weather Report | A weather board on the workshop wall showing a bright sun, while a rust-coloured dust storm rolls toward the open doorway. |

## 6. How to produce and deliver

1. **One family per batch.** Start with **Breaker Ridge** (11 images). Attach the hero image and sections 2, 3 and 4 every time, plus that family's table from section 5.
2. **Contact sheet first.** Make all of a family's images, then return them together as a contact sheet for review **before** final export. Fix the batch so it looks like one place.
3. **Deliver the masters:** PNG or WebP, 3:4, at least 600×800, named exactly `<slug>.png` (for example `circuit-breaker-recovery.png`).
4. **Don't** resize, compress or rename for the website. The repo converts each master to WebP at 600×800 and 300×400 (under 100 KB each), records it in `asset-manifest.json`, and checks every lesson still resolves to art.
5. **Record provenance** for each batch: the tool used, the account, and the date. All of it is recorded in `docs/design/assets.md`.

### A starting prompt (per image)

> Using the attached poster as the style reference, create a 3:4 portrait illustration, 1200×1600, in the same mid-century space-western screen-print style: flat shapes, restrained grain, palette of night blue, teal, amber, rust and sand only. Setting: [family setting and landmarks from section 4]. Subject: [picture from section 5]. One clear focal silhouette in the centre, readable when shrunk to 120 px wide. No text, letters, numbers or logos anywhere. No people except [as needed]. Do not include the cowgirl or the dog.

Drop the last sentence on the rare image where the cowgirl or the spaniel belongs.
