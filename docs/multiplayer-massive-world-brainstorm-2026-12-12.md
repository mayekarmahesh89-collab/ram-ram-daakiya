# Ram Ram, Daakiya! — Worldwide Multiplayer Massive-World Brainstorm
Date: 2026-12-12. BRAINSTORM/PLAN ONLY — no implementation, build, signups, spending, or API-key use. No Grok bot.

## Team roster (fictional personas, not Rockstar/AAA employees)
1. Aarav Mehta — Creative Director / core fantasy & engagement loops
2. Sofia Ramirez — Character Creator Director
3. Kenji Tanaka — Social Systems Designer
4. Priya Nair — Voice & Text Communication Lead
5. Marcus Cole — Shared Vehicle / Co-driving Lead
6. Elena Petrova — Massive World Director
7. Dev Patel — Google API Planning Specialist
8. Jamal Carter — Driving Physics & Skill Lead
9. Ingrid Larsen — Networking/World Scale Architect
10. Zara Khan — Trust, Safety, Economy & Live Ops

## One-sentence fantasy
Deliver something meaningful, meet someone unexpected, and take the beautiful road home — a trusted Daakiya whose parcel is a social passport and whose driving earns the road. Not GTA with parcels; consent is village hospitality and a visible mechanic.

## Pillars
1. Hand-drawn Haryana, believable not caricature; approved sheets are identity at every scale.
2. Delivery creates the meeting (relay, navigator, baraat convoy, chaupal handover).
3. Driving skill without cruelty: surface/weight/route/smoothness; parcel physics not health bars.
4. Consent visible: talk/text/ride/drive/friend/photo/location each separate, revocable, expiring.
5. Massive map, intimate population: small dense shards, hubs/events funnel people; density beats raw km2.
6. Identity free: skin/body/hair/cultural dress never paid or earned; cosmetics never power.

Signature moment: sunset baraat relay — mithai parcel, bridge blocked, ford crossing, stranger navigator by consent, stamp "Delivered together", marigold tassel unlock. Variants: chaupal chai adda, tractor-trolley tiffin crew, dawn convoy.

## Engagement loops
60s: read parcel, choose route/vehicle, move with feel, greet/hand over, stamp (care/smoothness/kindness not only speed). Village leg 45-90s, settlement leg 2-4min.
15min session: warm-up delivery, choice delivery, social delivery, return home/stamp/outfit. Clean stop every 4-5min.
Weekly village arc: market, school/kite, canal maintenance, wedding prep, baraat, harvest, chaupal feast. Missed parcels stack 7 days; no streak punishment/FOMO/energy/lootboxes.
Long term: stamps, vehicle mastery (Smooth Scooter/Ford Tractor/Gali Cycle), social stamps, festival roles, garage/home breadth not power.

## Character creator scope
In-world tailor/mirror/barber, test walk/wave/sit/ride before save. Presentation not sex: frame/hair/facial hair/outfit/voice/pronouns independent; male/female/everyone equal quality, non-sexualised.
MVP Tier0 (<90s playable): 4 body frames, 5 heights 1.50-1.74m (default courier 1.62), 3 builds, 12 skin tones, 6 faces, eyes/brows/nose/mouth 8/8/6/8, 10 detail toggles, 18 hair, 16 hair colours, 10 facial hair, 12 head coverings (pagdi/chunni/dupatta/cap/helmet/turban/hijab etc with consultants, free minute one), 16 outfits recolourable 3 zones from 48-colour palette, 8 footwear, 10 bags +12 accessories, 6 voice barks, 6 emotes. Silhouette-first recognition at 20m.
Tier1: mix-match 24 tops/18 bottoms, 24 patterns, festival sets, age presentation adults only, accessibility authored properly.
Dream: regional wardrobes co-designed, cloth ribbons, moderated pattern painter last.
Never: sexualised sliders, child avatars public, face scan, celebrity likeness, skin lightening unlock, religious dress as joke/paid.
Sync: ~32-byte bit-packed appearance descriptor in hello/on change only, palette indices, server validates unlocked indices, unknown future = safe default. Name/pronouns separate optional filtered.

## Social system
Ladder See -> Wave -> Play alongside -> Invite -> Talk -> Ride -> Friends. Emotes are real language default: Ram Ram, wave, follow/wait/sorry, bell/horn, chai, sit, dance, photo pose, help push, race?
Adda = temporary 2-6 party formed in world at chaupal/dhaba/bus stop/mela; persistent Toli crew later. Quiet Mode "Just deliver": no invites/text/voice/photo, name hidden.
Spaces with verbs: chaupal sit/adda, dhaba chai/co-op orders/convoy, mela stalls/dance/kite, post office relay/letters, canal ghat quiet, school races/kabaddi.
Co-op: relay daak 2-4 couriers, two-person carry, tractor+guide, dhaba rush, baraat escort, harvest relay, monsoon ford help. Shared rewards, no parcel theft/PvP.

## Consent matrix (default stranger = presence + emotes only)
| Action | Default | Grant | Expiry/revoke |
|---|---|---|---|
| See avatar/emotes | On in shard, rate-limited | Join public shard; guest hides name | Hide courier/leave shard; mute emotes |
| Preset phrases | After mutual wave | Wave-back opens wheel | 10min/separation; walk away |
| Free text | Off | Both accept; friends may pre-allow | Session/adda; mute/block/leave |
| Voice | Off always, PTT | Both accept Ram Ram Ring; separate from text | Session/encounter, >25m 30s, one-tap hangup; auto-expire |
| Passenger ride | Off | Driver offers seat, passenger accepts; destination/comfort shown | One ride/10min; Let Me Off anytime safe stop |
| Drive my vehicle | Off | Owner offers keys stopped/low speed, accept | Timed/one trip; owner reclaim safe; auto-return |
| Adda/party | Request only | Invite card who/what/voice-text status | Session; decline invisible, leave anytime |
| Friend/re-meet | Off first meeting | Both Stay Friends or courier code | Mutual; unfriend/block sever + shard separation |
| Photo/video | Posed only | All in frame accept; tagging separate | Single capture; decline blurred/excluded |
| Location | Village-level only | Adda/friend accept; precise separate toggle | 15min auto-expire; stop instantly |
| Gift/trade | Off | Both confirm; recipient may decline unseen | Single exchange; daily caps, no currency trading launch |
| Home visit | Off | Owner per-visit invite | Eject/leave ends; address never shared |
| Race/challenge | Request only | Both accept start line | One event; quit no penalty |
Rules: decline invisible/costless, no re-invite after decline that session, consent never transfers between actions, block = mutual invisibility + no matching, mute instant silent, report <=3 taps, Safe Mode one tap. Grant UI shows who/what/how long/how to undo in player language + Hindi/Hinglish.

## Voice/text
Ram Ram Ring: within ~6m marigold ring, both tap Talk, handshake, spatial voice fades in; decline/timeout = ring fades, no rejection message. Unconsented nearby see mouth bob/"..." not audio.
Spaces: proximity consented ~18m spatial, chaupal circle <=8, party/toli radio, vehicle intercom after co-drive consent. PTT default everywhere (V / >=48px button), mic off every session, no load permission prompt, open-mic only party/intercom opt-in with MIC LIVE indicator. Background-audio guard = deliberate hold only.
Quick phrases voiced/captioned/translated: Ram Ram, Dhanyavaad, Ruko, Mere peeche aao, Dhakka lagao, Chai piyoge, Raasta idhar hai, Bahut badhiya, Maaf karo, Phir milenge.
Boli Bubbles captions hand-drawn, listener language + original optional; speaker opts into transcription. Haryanvi likely Hindi fallback; custom vocabulary, WER gate with native speakers. Voice masking presets, honest not anonymity.
Text scopes nearby consented/party/vehicle, no global chat, rate limit, link/PII block, multilingual Hinglish filter, ephemeral.
Minors: under-13 no voice/free text/DM/friend strangers; 13-17 friends-only approved, no adult stranger voice; if age unassured design as minors present. Legal review COPPA/GDPR-K/UK/EU/India DPDP before voice.
Tech: WebRTC Opus 24-32kbps (~14MB/h/stream), mesh <=4 party + TURN, SFU for proximity/chaupal/intercom (hides IPs, enforces consent tokens). Mouth-ear <300ms target, captions lag 0.5-2s. No recording default; rolling on-device report buffer only later with explicit policy/legal.
Costs: SFU egress + STT are budget. STT order $0.01-0.03/min transcribed, translation ~$20/1M chars; transcribe once, group listener languages, cache phrases, caps.

## Shared vehicle rules (Saathi Rules)
Driver drives; passenger always can leave; owner sets seat access/max speed; ask before voice/music/destination/handover; kick only safe stop; comfort beats speed (Aaram Se cap); rewards shared; no surprise detours; block means block; offline preview labelled.
Seats/roles: driver, navigator pins/callouts, handler balance/sort, spotter reverse/ford, DJ, mechanic push/repair, photographer, instructor dual brake. Passenger meaningful action every ~20s in active job.
Vehicles: cycle2 (carrier/co-pedal), scooter2 pillion, tractor driver + trolley 4-6 crew, auto4, car5 (new hand-drawn asset pass required), pickup5-7, bus13-21 dream, truck3+cargo dream. Cargo vs seats trade visibly.
Enter specific seat <2m/s moving; exit safe side/ghost; handover request/offer+accept stopped or <2m/s straight hold confirm, authority token + state, 0.5-1s blend, cancel keeps driver. Driver disconnect auto-brake, trusted passenger takeover offer; emergency brake cooldown no steering.
Owner modes private/friends ask/crew/open lift/taxi board; per-seat lock, music/pin/brake permissions, borrow duration/return. Learner mode, split-control opt-in comedy/accessibility, lift board destination/detour shown, parked vehicle mini-chaupal, convoy/baraat, passenger lean/balance.
Sync: server owns seats/permissions/token/validation; driver predicted 20-30Hz, passengers seat-parented role inputs ~10Hz/events, observers interpolate 100-150ms. Transactional handover, ack fail = auto-brake.

## Massive map scale options
Current 0.32x0.24km 0.077km2 scooter cross ~0.5min.
Tier1 Daak Cluster 1.6x1.2km 1.92km2 scooter 2.4min straight (route 1.2-1.4x): 3 villages+kasba edge, first streaming proof.
Tier2 District 4x3km 12km2 scooter 6min straight, designed 8-10min route: first massive public map, recommend aim first.
Tier3 Pradesh 10x8km 80km2 scooter15/car8.6/highway6.7min: dream launch, ~130km road graph procedural+hero nodes.
Tier4 Maha 20x16km 320km2 scooter30/car17: federate 4 regions, not one plane. 40x32km absurd continent do not build single plane.
Districts: Sarsonpur heartland, canal country, farm belt, kasba towns, mandi city quarter 800x600m, highway corridor, Aravalli ghats, desert edge, river east ferry/bridge, rotating mela grounds. Landmarks readable 1-3km.
Roads: pagdandi1.5-2.5m, kachcha3.5-4.5, gali4.2-4.6, link5.5-7, district7-9, highway10-14, expressway22-30 rare, ghat5-7, desert4-6. Loops/triangles route choice.
Density: visual event 20-40s, decision/POI 60-90s, settlement/service 3-5min, villages1.5-2.5km kasba4-6km. Fill-first, daily route, moving mela, convoy departures.
Streaming: 256m tiles, LOD 0-80 full/80-250 simplified/250-800 HLOD/800m-3km impostors, ink near only, instancing/atlases, predictive road-graph preload, workers, floating origin, fog/haze. Budgets <=220 draw desktop/<=140 mobile, <=450k/250k tris.
Fast travel diegetic earned bus/train/truck lift between discovered post offices, time/cost, cargo excluded unless contract; emergency return home abandons cargo.

## Driving physics & skill
Speed is a place: village slow, earn speed leaving. Roster cozy-realistic: cycle28km/h (40 downhill), scooter55, auto55, tractor26 (32 road later), hatchback110 highway 0-100 11s brake100-0 ~46m turn10.5m, pickup120, truck80 loaded, bus80. Village caps by road class/design.
Signature verbs: tractor pivot turn dirt, scooter rear slide, cycle skid, car handbrake drift, auto comedy drift, rangoli drift festival, parcel smoothness scoring, surface literacy asphalt.90 concrete.85 dirt.65 gravel.50 wet.55 mud.35 ford drag/field drag.
Assists Saathi/Daakiya/Ustaad separate leaderboards, graduation celebrated. Controls keyboard/touch/gamepad analog triggers/rumble. Damage cosmetic + pull/top-speed only, never dead/failed delivery, repair social/free.
Collision zones Peaceful village ghost, Friendly open road capped impulse rammer loses speed, full contact opt-in arena only. Daily 6am Milk Run ghost, weekly long route, convoy roles, skill battery gali slalom/brake box/ford/reverse dock/drift circle.

## Networking/world scale
Many small lively villages feel one massive world. Shards: Phase1 cap10 soft8 one village; Phase2 cap24 soft18 village+fields; Phase3 cap64 soft48 district ~1.3x1km; Phase4 cap128-200 region4x3km; dream500 only authoritative+impostors. Visible detailed <=24 <35m, impostors25-60 35-80m, dots/dust >80, no replicate >120. Hub detailed cap ~40 overflow mirrored gali.
Interest spatial hash60m, subscribe 180x180m, near15-20Hz mid5Hz far1-2Hz idle1Hz hysteresis, friends/party/vehicle always near logic.
Bandwidth binary16-24B state: uplink foot12Hz~4kbps vehicle20Hz~8kbps, downlink20 near~60kbps hub40~120kbps. JSON Phase1 fine, binary Phase3.
Regions APAC Mumbai/Singapore, Frankfurt, Virginia, Oregon, Sao Paulo, Sydney Phase3+; ping probe, friends override latency warning >200ms, private pin creator region, no live region migration. 200ms survivable, 300 ceiling shared driving.
Sync client60, foot12/idle2, vehicle20, snapshots15/5/1-2, interpolation100-180ms adaptive, extrapolate<=250ms, snap>3m foot>5m vehicle. Driver-authoritative relay clamps first; authoritative simplified bicycle sim Phase3+.
Persistence character recipe <2KB versioned, garage server ledger when economy, home separate instance owner+7. Guest first, optional device ID, optional account later, friend codes DAAK-XXXX.
Anti-cheat server schema/rate/speed/teleport/bounds/enums, economy ledger, pass-through remotes, shadow moderation, 10min state ring auto-delete unless reported.
Costs planning: <=50CCU $0 free relay, 50-500 ~$5-25/mo, 500-5k ~$100-600, 5k-50k ~$2k-15k; voice>egress>compute>storage. Spend cap degradation voice->text->emotes, survive $5/mo.
Gate: CSP wss spike first; if blocked hosting/runtime change required.

## Google API options + decision needed
Principle: Google window/translator, never bricks. Fictional hand-drawn world = gameplay/physics/multiplayer/offline. Maps policies prohibit caching/bulk download/derived content incl tracing satellite/building terrain; results on Google Map or attribution. Rural Haryana 3D/StreetView coverage weak.
Good uses: Daak Atlas live Maps JS globe lobby menu-only lazy, Places Autocomplete hometown opt-in coarse city + Place ID only, Geocoding rare pin, Translation chat original+translated, Speech-to-Text PTT captions logging OFF, Text-to-Speech NPC/accessibility with browser fallback, StreetView/3D Tiles jharokha windows dream capped, Routes real-route postcard garnish only.
No: Places Search bake POIs, Elevation derived terrain, Geolocation/GPS ever, tracing real village/roads, caching tiles/POI/routes, unrestricted key browser, server keys client.
Pricing planning global free caps Essentials10k/Pro5k/Enterprise1k monthly; Dynamic Maps $7/1k, Autocomplete$2.83, Geocoding/Routes$5, StreetView$14, 3D Tiles$6/root session, Translation500k chars free then $20/1M, STT60min free then ~$0.024/min no-logging, TTS4M std free. India pricing ~70% lower/7x caps only if billing+majority usage India; worldwide budget global. Scenarios 10k sessions 1 map load $0, 100k maps ~$630/mo, +3D every session +~$594, Places Search catastrophic. Rule <=1 map load, <=1 autocomplete, 0 search/routes/elevation core loop/session.
Security: client key referrer+API restricted exact domain, server keys proxy auth/rate/caps, separate projects/keys, quota daily cap wallet lock (alerts do not stop spend), kill switch hand-drawn fallback, privacy/terms attribution.
Questions later (never key in chat): exact product name, Cloud project/billing country/payment, quota/alerts/restrictions set, domain+backend, monthly ceiling ₹0 or fixed, fictionalised acceptable forever, hometown city-only/no GPS/other players see, voice scope/age/consent wording, languages first, commercial model, priority order.

## Economy/live ops/safety
Currencies Daak Tokens deliveries, Phool seasonal, Seva non-spendable reputation system-verified only no player ratings. Spend outfits/paint/garland/home/dhaba sharing; earnable, no trading launch, gifting cosmetic capped decline unseen. Homes courtyard instanced lanes invite neighbours, no raid/decay/rent. Garage customise curated stickers no free UGC until moderation.
Festivals mela/Diwali/Holi opt-in colour/harvest/monsoon/wedding/kite, rewards return, cooperative goals. Village Council hosting tools only no ban power, transparency aggregate reports.
Monetisation if ever fixed cosmetic/supporter transparent, earnable alternative gameplay-adjacent, caps/refunds/local currency, no lootbox/gacha/energy/streak/countdown/premium conversion confusion.
Moderation ladder filter/rate -> mute/separation -> human -> voice ban -> social ban solo remains -> account severe; appeals. Red-team 20 scenarios victim ends contact <=2 taps/5s, block never re-shard 100 joins, decline re-invite impossible, minor zero exceptions, consent comprehension >=9/10.

## Staged roadmap
Phase0 current playtest: approved assets/feel gates assets>=85 feel>=75 zero blockers, proof/FPS, multiplayer decision after playtest, CSP spike planning, no Google in build.
Phase1 small shard: relay cap10/soft8 private codes + fill-first, character Tier0, emotes/preset phrases, adda, passenger scooter/tractor, mute/block/report/Quiet, one co-op delivery, honest offline/live states. No stranger voice/free text/massive map.
Phase2 social village: cap24, friends/codes, filtered text mutual, party voice <=4 PTT if age/budget/legal ready, garage persistence, courtyard homes invite, Tier1 cluster1.92km2, car/auto shared if asset pass, convoy/mela.
Phase3 massive region: Tier2 district12km2 streaming, cap64 interest/binary/authoritative vehicle, SFU proximity/chaupal/intercom consent, captions/translation capped, highway/car/truck/bus routes, daily Milk Run, Google atlas/hometown optional quota.
Phase4 worldwide live world: Tier3 80km2 pradesh + federated regions, multi-region shards128-200, seasonal live ops, regional wardrobes/districts, voice translation, homes/economy ledger, moderation staffing. Tier4 only federation.

## Costs/decisions
Decide after playtest: public+private vs private only, Cloudflare account owner, $0 hard vs $5/mo then scaling caps, voice party vs proximity first, age policy, Google exact product/billing/budget/domain, languages, commercial model, moderation staffing budget. Biggest costs voice SFU/STT + human moderation, not movement relay.

## What NOT to build
Open stranger proximity voice, global chat, real GPS/location, traced Google geography/cached map data, one giant empty continent, 500-player plaza, PvP/ramming economy, parcel theft, pay-to-win/lootboxes, child avatars, face scan, free-text UGC signs/clothing launch, trading/RMT launch, mandatory account/real name, fake players online, car generic realistic asset, massive map before shared seat fun, voice before age/moderation/budget.

## Highest-engagement first slice
After Phase0 gates: private-code + fill-first 8-10 shard Sarsonpur, Tier0 creator, emotes/quick phrases, Ram Ram consent, scooter pillion + tractor trolley crew, one sunset baraat relay/tiffin ford co-op delivery, chaupal/dhaba adda, stamp book, block/hide/Quiet. Test 30 players: >=70% greet3min, >=80% 3 deliveries, median>=12min, >=50% memorable interaction, >=40% relay/pillion, >=40% return48h, >=90% consent clarity, safety zero severe unresolved. Second Ride test >=70% choose another shared ride.
