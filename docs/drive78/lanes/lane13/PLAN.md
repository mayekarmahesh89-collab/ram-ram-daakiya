# Drive78 lane13 haveli courtyard decision — PLAN

Base f62b966 ~/workspace/goals/ram-ram-daakiya-feel-pass/hidden_files/drive75/repo (read-only).
Work ONLY lane13/. Read drive76/haveli2 PLAN+REPORT (prototype unwired, D1-D5).
Job: assess wiring cost/risk precisely vs current code (back wall/roof, colliders,
HAVELI_ROOM clamp, registry, ladder), decision-ready checklist + smallest safe
Phase-A slice that does NOT half-break shipped hall; implement only if provably
safe with tests, else spec+test only.
Steps: 1) grep/read haveli() in testLoop, buildings registry, dakghar HAVELI_ROOM/
insideHaveli, animals keep-out, ladders, colliders, houseEnter tests.
2) Quantify each wiring touchpoint (file, lines, invariants, tests that break).
3) Clone --shared, symlink node_modules; candidate Phase-A = unwired spec import
(haveli2.ts+test) only if zero runtime wiring; verify tsc+target tests.
4) REPORT.md worst-first D1-D5 rec, PATCH.diff, scratch commit.
NO panel/GitHub/purchases/label/downloads. Gate0 UNPASSED, Opus NOT run.
