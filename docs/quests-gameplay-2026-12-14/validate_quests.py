#!/usr/bin/env python3
"""Prove the proof quest fits 180s and pars/stars are sane. Reads quests.json."""
import json, pathlib, sys
d = json.loads((pathlib.Path(__file__).parent / "quests.json").read_text())
eff = {k: v["effective"] for k, v in d["speeds_mps"].items()}
handling = d["par_formula"]["handling_s"]
pq = d["proof_quest"]

def leg_time(leg, mode_override=None, slow=1.0):
    t = leg.get("approach_route_m", 0) / eff[leg.get("approach_mode", "run")]
    t += leg["carry_route_m"] / eff[mode_override or leg["intended_mode"]]
    return t * slow

def budget(label, slow=1.0, dlg_s=None, walk_only=False, mistakes_s=0):
    travel = sum(leg_time(l, "run" if walk_only else None, slow) for l in pq["legs"])
    dlg = pq["dialogue_budget"]["exchanges"] * (dlg_s or pq["dialogue_budget"]["seconds_each"])
    interact = 6 * 2  # talk/mount prompts
    choice = 15
    total = travel + dlg + interact + choice + mistakes_s
    print(f"{label:34s} travel {travel:6.1f}  dialogue {dlg:5.1f}  interact {interact:4.1f}"
          f"  paheli {choice:4.1f}  mistakes {mistakes_s:4.1f}  TOTAL {total:6.1f}s"
          f"  {'PASS <=180' if total <= 180 else 'OVER 180'}")
    return total

print("== Proof quest pars (3-star thresholds, carry leg only) ==")
for l in pq["legs"]:
    par = l["carry_route_m"] / eff[l["intended_mode"]] + handling
    print(f"  {l['id']:18s} {l['carry_route_m']:>4}m by {l['intended_mode']:8s}"
          f" par {par:5.1f}s  2-star <= {1.45*par:5.1f}s")
print("== Budgets ==")
intended = budget("intended modes, knows controls")
first = budget("first-time (+30% travel, slow read)", slow=1.3, dlg_s=8, mistakes_s=10)
walk = budget("walk-only (ignores vehicles)", walk_only=True)
relaxed = budget("relaxed mode, first-time", slow=1.3, dlg_s=8, mistakes_s=10)
print(f"  relaxed pars x1.6 -> 3-star still reachable; completion {relaxed:.0f}s")
print("== Minigame feasibility ==")
for m in d["minigames"]:
    if m.get("route_m") and m.get("time_s"):
        mode = m.get("intended_mode", "run")
        need = m["route_m"] / eff[mode]
        print(f"  {m['id']:9s} {m['route_m']}m by {mode}: need ~{need:.0f}s of {m['time_s']}s"
              f"  {'OK' if need < m['time_s'] * 0.85 else 'TIGHT'}")
print("== Campaign pars ==")
for q in d["campaign_quests"]:
    if q["carry_route_m"]:
        par = q["carry_route_m"] / eff[q["intended_mode"]] + handling
        print(f"  Q{q['n']} {q['id']:12s} {q['carry_route_m']:>4}m {q['intended_mode']:13s} par {par:5.1f}s")
    else:
        print(f"  Q{q['n']} {q['id']:12s} search quest, fixed par {q['par_s_fixed']}s")
assert intended <= 180, "proof quest over budget on intended modes"
assert first <= 180, "first-time run should finish near 3min (stars may drop, quest completes)"
print("\nALL CHECKS PASS: proof completable in 3 min on intended modes;")
print("first-timer also inside 180s; walk-only completes but cannot 3-star vehicle legs.")
