# 07 – Game Balancing, Exploits & Obsolete Mechanics

Goal: find obvious exploits, dominant strategies, and mechanics made pointless by another system or by a bug. Line numbers are from commit `65e36b1`. These are gameplay/economy observations; they are separate from the security findings in `01-security-privacy.md`.

---

## P0 – clear exploits / broken economy

### B1. Lottery has positive expected value and no cooldown (infinite money)

Evidence (`src/ui/MissionsProgressModal.ts`):
- Ticket prices scale with level (`:1975-1980`): bronze/silver/gold = `100/500/2000 × 1 / 2 / 4 / 10` (level 1–3 / 4–6 / 7–11 / 12+).
- Outcome table (`:2295-2313`):
  - `roll >= 0.99` → **1%** chance ×12
  - `roll >= 0.94` → **5%** chance ×6
  - `roll >= 0.80` → **14%** chance ×3
  - `roll >= 0.52` → **28%** chance ×1.5
  - else **52%** chance ×0
- Payout `ticket.price * mult` (`:2355`).
- Expected return per ticket = `0.01*12 + 0.05*6 + 0.14*3 + 0.28*1.5 = 1.26×` — **+26% expected profit on every ticket**, with zero possibility of losing more than the ticket.
- There is no enforced limit: `LOTTERY_COOLDOWN_MS = 5 * 60 * 1000` (`:72`) is unused; `getLotteryState()` always returns `{ isActive: true }` (`:366-368`) and ignores `player.lotteryState`; `ticketsLeft` is read but never enforced (`:2005-2006`); there is no UI/logic that decrements `player.lotteryState` or checks `nextAvailableAt`.
- Each draw takes ~3.75 s. At level 12+, gold costs €20,000, expected net +€5,200 per draw (~€1,387/s with perfect play / autoclicker); at all levels the expected profit is positive, so even manual repetition prints money.

Fix options: make the table negative-EV (e.g. lower multipliers/probabilities so EV < 1; with current probabilities, sum multipliers must be < 100), and/or enforce the intended cooldown + ticket count in `player.lotteryState` (`ticketsLeft`, `nextAvailableAt`) on purchase and persist it. Add a unit test asserting EV < 1 and that exceeding tickets/cooldown is rejected.

---

### B2. Börsen-Boom is completely bypassed by the actual sale code (event only cosmetic)

Evidence:
- Boom event: `src/core/BaseSystem.ts:936-965` announces “2x Verkaufspreis” for 180 s on a random discovered ore.
- `Player.getOreSellMultiplier()` returns 2.0 during boom (`src/core/Player.ts:2122-2128`).
- The only callers of `getOreSellMultiplier` are `Player.sellCargo()` (`:2131-2144`) and `Player.sellSpecificOre()` (`:2146-2164`) — **neither is called anywhere in the current UI/game code** (grep finds definitions only).
- The real MarketModal sale paths ignore the multiplier:
  - `sellMarketOreFromPlayerOrDepot()` (`src/ui/modals/MarketModal.ts:532-569`) uses base `ORE_DATA[oreKey].value` at `:563-564`.
  - `sellAllMarketOres()` (`:571-603`) adds base `oreDataMap[ore].value` at `:580` and `:590`.
  - `DepotModal.sellDepotOre()` / `sellAllDepotOres()` (`src/ui/modals/DepotModal.ts:1070-1109`) also use base values.
- Meanwhile the MarketModal UI *does* display the boosted price (`MarketModal.ts:64, 98-100`), so the player sees €2x in the list/subtotals but receives €1x when selling.

Impact: the random market event is mathematically useless; the displayed price is wrong; the only working boom code is dead. This is probably the single clearest “mechanic made obsolete” bug.

Fix: centralize the sell-price calculation (e.g. `getOreSellValue(player, oreKey)` using `getOreSellMultiplier`) and use it in every actual sale path (MarketModal, DepotModal, Player methods, Mars market if intended). Add a test with `activeBoom` set for a single ore and assert both UI and payout use 2x. Remove/route dead `sellCargo`/`sellSpecificOre` accordingly.

---

### B3. Subsurface stations are shared across Earth and Mars (cross-planet exploit)

Evidence:
- `SubsurfaceStation` has no `planet` field (`src/core/BaseSystem.ts:90-104`).
- `subsurfaceStations` is a single array (`BaseSystem.ts:234`); `buildPneumaticStationAtPlayer`, `buildFuelStationAtPlayer`, `buildRepeaterAtPlayer`, `getNearbyStation`, `computeVeinLinkSignal`, and `computeReturnFuelPlan` all iterate it without filtering by current planet (`SubsurfaceStationSystem.ts:49-55, 79, 182, 211-234, 304-430, 581-...`; `VeinLinkSystem.ts:79-150`; `PlayerStats.ts:66-129`).
- `BaseSystem.setPlanet()` hides Earth/Mars buildings and surface props (`BaseSystem.ts:1583-1640`) but **never hides/unhides or filters subsurface station sprites/labels**.
- `getSubsurfaceSaveData` / `loadSubsurfaceSaveData` (`SubsurfaceStationSystem.ts:873-924`) save/restore stations without a planet tag; `initSubsurfaceStations` re-spawns all stations (`:49-55`), so they appear in both worlds.

Consequences:
- A repeater built on Earth at depth <=65 m counts as connected on Mars and extends Mars signal; a fuel station built on Earth can be found/used as a Mars return target or refuel stop at the same `(gx, gy)`; a tube station can deposit into the *active Mars depot* while physically being an Earth station (`depositOresAtStation` uses `getActiveDepot()`).
- Stations occupy the same coordinates on both planets (`exactOccupied` checks ignore planet), blocking placement and causing sprite/label clutter on the other planet.
- Fuel-return calculation (`computeReturnFuelPlan`) may select an Earth station while the player is on Mars, producing invalid/too-cheap return plans.

Fix: add `planet: 'earth' | 'mars'` to `SubsurfaceStation` (default `'earth'` for legacy saves), filter every query/signal/return-plan/render/save path by `currentPlanet`, hide/show sprites in `setPlanet`, and migrate old saves. Add tests for planet isolation and save/load.

---

### B4. Mars depot capacity can be farmed infinitely via reactor/station dismantle bug

Evidence:
- `buildPneumaticStationAtPlayer()` (`src/core/SubsurfaceStationSystem.ts:304-365`):
  - on Mars: `this.marsDepotCapacityBonus = ... + 20` (`:359-360`);
  - on Earth: `this.depot.capacity = ... + 20` (`:362`).
- `dismantleSubsurfaceStation()` (`:831-865`):
  - always `this.depot.capacity = Math.max(10, this.depot.capacity - 20)` (`:846-848`), and **never decrements `marsDepotCapacityBonus`**.
- `getDepotCapacity()` on Mars adds `marsDepotCapacityBonus` to the tier capacity (`BaseSystem.ts:1383-1391`).
- Build consumes a station gadget (€650 from the shop); dismantle refunds the same €650 in cash (`:754-756 / :781-783` use `item.price`), so each build+dismantle cycle has **zero net cash cost** (the gadget is consumed, then cash is refunded) and leaves **+20 permanent Mars depot capacity** while reducing Earth depot capacity by 20 (down to 10).
- Even without the net-zero cash loop, each 650 € Förderschacht gives +20 depot capacity, which is cheaper per slot than every normal depot tier (e.g. 850 € for +15 on tier 2; 2,600 € for +35 on tier 3; 6,800 € for +90 on tier 4 — 56–214 €/slot vs 32.5 €/slot for stations). Depot tier upgrades are therefore largely obsolete for capacity once stations are available.

Related Earth bug: `upgradeDepot()` (`src/ui/modals/DepotModal.ts:1322-1357`) sets `this.depot.capacity = nextTierData.capacity` at `:1350`, **discarding all +20 station bonuses** that were added to `depot.capacity`; players who built stations can lose capacity when upgrading the depot.

Fix: track depot capacity bonuses per planet (or compute total capacity from tier + station count instead of mutating `depot.capacity`), decrement the correct planet's bonus on dismantle, and don't overwrite bonuses on depot upgrade. Rebalance station capacity (cap number of station bonuses, lower bonus, or make depot tiers cheaper/more rewarding). Add Mars/Earth tests.

---

## P1 – significant balance/flow bugs

### B5. Refinery output bypasses depot capacity; output chute/transfer is dead

Evidence:
- `processRefineryTick()` (`src/core/RefineryLogic.ts:112-155`) on completion directly does `products[barKey] = ... + 1` in `host.depot.products` (`:117-121`) and components in `host.player.components` (`:145-152`); there is **no `depotCapacity` check**.
- The `RefineryModal` still has a finished output chute and `transferFinishedToStorage()` (`src/ui/modals/RefineryModal.ts:1333-1371`) with capacity checks, but `processRefineryTick` never pushes into `refinery.finished` (except migrating legacy `finished` at `RefineryLogic.ts:79-85`). So the UI/feature is mostly dead and all produced goods auto-appear in the depot even if it is full (and `depot.products` can exceed capacity).
- `RefineryLogic.test.ts` explicitly asserts direct insertion into `host.depot.products`, so this is the current intended test behavior.

Impact: capacity upgrades are bypassed for manufactured goods; product inventory can grow unlimited; the output-chute UI misleading. Decide: (a) if auto-storage is intended, enforce `getDepotCapacity`/`getDepotTotalCount` in the core logic and remove dead finished/transfer UI; or (b) route finished jobs to `refinery.finished`, require transfer (with capacity), and update tests. Either way add capacity tests.

### B6. Earth→Mars rocket manifest hides/strands Earth cargo and cannot use the Earth depot

Evidence (`src/ui/modals/MarsModals.ts`):
- `getAvailableTransitOres(true)` (`:68-88`) reads cargo + `this.earthDepotOres` for Earth departure; it **does not read `this.depot.ores`**, which is the actual Earth depot (`BaseSystem.getActiveDepot()` returns `this.depot` on Earth).
- `earthDepotOres` is only ever assigned by `applyRocketManifestSelection(true)` at `:375` (and loaded from saves/initialized empty at `BaseSystem.ts:393, 1206, 1680`); it is a shadow container separate from the real Earth depot.
- The manifest input default is `value="0"` (`MarsModals.ts:176`). If the player launches without explicitly selecting items, `applyRocketManifestSelection(true)` moves all current cargo into `earthDepotOres` (`:373-376`) instead of the real depot. On arrival/return, those ores do not appear in Earth depot UI, market, or capacity counts; they are only recoverable via the next Mars manifest or as Mars factory fuel (`getAvailableMarsFactoryFuel`, `:997`).
- On Mars departure (`isEarthDeparture=false`), leftovers go into `marsDepotOres`, which works; the Earth path is inconsistent.

Impact: players lose visible access to Earth cargo/depot ores when launching to Mars; Earth depot ores cannot be chosen for the Mars flight; possible data-loss confusion. Fix: use `this.depot.ores` for Earth departure, return unselected items to `this.depot.ores`, remove/deprecate `earthDepotOres` (migrate old saves), and add a capacity/selection test. Also decide whether rocket manifest should enforce cargo capacity (currently it puts selected items into `player.cargo` with no `maxCargo` check, `:347-373`).

### B7. Offline powerplant income uses outdated tier values (method does not exist)

Evidence:
- `OfflineShiftCalculator.ts:52-57`:
  ```ts
  const tierCfg = bs.getPurchasableBuildingTierData?.('powerplant', curTier);
  const baseIncome = tierCfg?.cashPerTick || (curTier === 1 ? 90 : curTier === 2 ? 210 : 420);
  ...
  ppCash = Math.round(offlineTicks * perTick * 0.5);
  ```
- `getPurchasableBuildingTierData` is **not defined anywhere** (grep only finds this call), so the fallback is always used.
- Actual config (`src/config/buildingsConfig.ts:159, 169, 179`): `cashPerTick` = **90 / 320 / 1100** for tiers 1 / 2 / 3.
- Offline tier 3 (3h cap = 1,350 ticks, grid mode): fallback gives `1350 × 420 × 0.5 = 283,500 €`; actual 50% of tier-3 income should be `1350 × 1100 × 0.5 = 742,500 €` (tier 2: `141,750` vs `216,000`). Existing `OfflineShiftCalculator.test.ts` only covers tier 1.
- Offline drone income (`:66-85`) uses `min(25, floor((offlineSec/45)*tier))` and a pool `EARTH_DRONE_ORES` without `titanium`; active drones use cycle times 18/12/8 s and tier 3 includes titanium (`DronePowerModal.ts:207-214`, `buildingsConfig.ts:149`). Offline is 2.5–5.6× slower than online and caps at 25 units, which may be intentional but is not documented/consistent.
- Powerplant mode can be switched freely at any time (`DronePowerModal.ts:744`): play in `factory`/`drones` mode for the speed boost, switch to `grid` before quitting to get the best offline cash — no meaningful tradeoff.

Fix: use `PURCHASABLE_BUILDING_TIERS.powerplant[curTier-1]` (or add the host method), test all tiers; decide/document offline drone rate and make active/offline formulas consistent; consider a mode-switch cooldown or make the mode choice matter.

---

## P2 – tuning / design / obsolete systems

### B8. Mars factory energy is dead code (or free energy)

- Current active Mars factory UI says “Ares-Fusionsreaktor … Autarke Energieversorgung aktiv” (`src/ui/modals/MarsModals.ts:1323-1341`), and `enqueueMarsFactoryJob()` (`:1134-1154`) never checks or decrements `marsFactory.fuelCoal`.
- `addMarsFactoryFuel` (`:1000-1024`) and `fuelCoal` still exist; the legacy renderer still displays a burner and requires 1/2 coal per job (`renderMarsFactoryLineLegacy`, around `:1183`), but the active renderer does not.
- So either the fuel/burner mechanic is intentionally obsolete (remove `fuelCoal`, `addMarsFactoryFuel`, legacy UI) or the current factory is effectively free-energy (if fuel is meant to matter, enforce check + deduction in `enqueueMarsFactoryJob`; add UI).
- Mars factory slot upgrades reuse Earth `REFINERY_SLOT_UPGRADES`: costs 4,500/18,000 (smelt) and 7,500/28,000 (craft) in `buyMarsFactorySlot` / render (`:1047-1066`, `:1194`, `:1303`). On Mars with ore values 6,000–105,000 and mission rewards in the millions, these upgrades are essentially free and inconsistent with `MARS_FACTORY_MACHINE_TIERS` (250k–3.5M). Consider Mars-scaled slot costs.

### B9. Mars refined goods cannot be sold through the Mars market (flow gap)

- `processMarsFactory` puts refined bars into `marsFactory.output` / components into `player.components` (`MarsModals.ts:1111-1120`), and the “Waren ins Fahrzeug übernehmen” button moves `marsFactory.output` into `player.factoryProducts` (`:1328`, `:1346`), not into cargo.
- `openMarsMarketModal`'s `getCounts` (`:666-675`) counts only `player.cargo` and `marsDepotProducts`; it never counts `player.factoryProducts` or `marsFactory.output`. `MARS_REFINED_ORES` values (17,500–145,000) and `MARS_FACTORY_PRODUCTS` values therefore cannot be realized at the Mars market; bars are only useful as synthesis inputs (which is fine if intended, but the market listing/values and the “into vehicle” label are misleading). `MARS_FACTORY_PRODUCTS` components go to `player.components`, also not market-visible.
- On the Earth market, Mars product keys are not in `FACTORY_PRODUCTS`, so `MarketModal` falls back to `val = 0` (`MarketModal.ts:205-210, 678-686`) if such keys ever appear in `player.factoryProducts` — another reason not to let them leak into the Earth product list.
- Decide whether refined Mars goods are meant to be sellable; if yes, add a consistent transfer path and include `factoryProducts`/`marsFactory.output` in Mars market counts and `marsDepotProducts` deposit; if not, remove them from market lists/values and rename the collect button.

### B10. Passive drone tier 3 greatly outpaces earlier tiers; target selection removes randomness

- `buildingsConfig.ts:117-153`: drone hangar tiers give:
  - T1: 1 drone / 18 s, ores coal/copper/iron/tin (average raw ≈ 102.5 → ~5.7 €/s)
  - T2: 2 drones / 12 s, adds silver/gold (avg ≈ 240 → ~40 €/s)
  - T3: 3 drones / 8 s, includes emerald/sapphire/ruby/diamond/titanium (avg ≈ 2,162 → **~811 €/s** with auto mix, or **~2,812 €/s** with target `titanium` once discovered)
- Cost increases only ~3× from T2 to T3 (12.5k → 38k plus components), while output increases ~20×. T3 also allows `targetOre` selection (`DronePowerModal.ts:180-189`) which makes the random distribution irrelevant for the chosen high-value ore.
- If this is meant as late-game idle income, consider weighting rare ores by rarity/value, lowering T3 frequency or values, or raising component costs. At minimum it’s worth a deliberate balance pass rather than accidental 20× step.

### B11. Free first rescue / SOS usable as fast travel; insurance/fee interplay

- Tablet SOS is available at any time when signal exists (`TabletAppsModal.ts:412-416`); it opens `EmergencyRescueModal` regardless of fuel/hull. The first rescue is free and can teleport the player and full cargo to the surface (`EmergencyRescueModal.ts:270-282`); insurance rescue (if active) also teleports and clears only the insurance (`:431-445`), while normal consumption is not enforced by fuel.
- If the intention is emergency-only, gate SOS on low fuel/hull (or add cooldown/reduced cargo) so it isn't just a free/cheap surface elevator; if teleport is intended, make that explicit. Uninsured fee is `min(cash, max(150, depth*12))` (`:14`), so a player with zero cash pays €0 (only loses cargo) — spending cash before rescue can reduce the fee; worth deciding whether fee should be calculated from cash at incident time or a fixed claim.

### B12. Earth geologist repeatables / misc balance notes

- Earth geologist quests are infinitely repeatable; from the 2nd completion `resolveGeologistQuest` scales requirements by 1.5× but gives **2 components** (instead of 1), 1.5× cash and 1.5× XP (`geologistConfig.ts:190-217`). Requirements are only raw ore (no time/cooldown). This is an unlimited component/XP faucet for the earth tech path; Mars quests are one-time (`completedMarsGeologistQuestIds`). Decide if repeatables are intended to be unlimited; if not, cap them or scale component yield less aggressively.
- The Earth depot/market `sellAllMarketOres` clears the entire cargo array even for unknown/component keys (`MarketModal.ts:577-595`) — data loss potential; filter to known ores or keep unknown items.
- Mars market sells water samples for 60,000 while the Earth researcher mail pays 85,000 (`MarsModals.ts:662, 667`); clearly dominated, except as a convenience at a 29% loss. Not an exploit, but consider removing or labeling it as a convenience trade.
- `MissionsProgressModal.getLotteryState`/`player.lotteryState` and `LOTTERY_COOLDOWN_MS` are dead; see B1.
- `getPneumaticStationCost` / `getGeothermalStationCost` (`VeinLinkSystem.ts:46-58`) are no longer used by the build path (station gadgets are fixed 650 € in `EXPEDITION_ITEMS`), and `getAvailableStationCount`/`getUsableStationKey` still know legacy `tube_s2/s3`/`fuel_s2/s3` that no shop sells (`buildingsConfig.ts:210-233, 314-371`). Clean up or reintroduce tiered station items; currently research tier only raises max depth for the same cheap 650 € module.

---

## Suggested order for balancing fixes

1. **B1 lottery** (easy to fix, prevents trivial money printing).
2. **B2 boom sale multiplier** (central price helper; fixes misleading UI + restores event).
3. **B3 planet-tag stations** + **B4 depot capacity bonus/dismantle** (both are economy-breaking and share save-data migration work).
4. **B5 refinery capacity** / B6 rocket manifest.
5. **B7 offline powerplant values** + B8 Mars factory energy/slots.
6. Tuning decisions B9–B12 with the owner.

Add regression tests alongside each fix (especially EV, boom payout, planet filtering, Mars build/dismantle capacity, refinery capacity, manifest left-overs, offline tier 2/3).
