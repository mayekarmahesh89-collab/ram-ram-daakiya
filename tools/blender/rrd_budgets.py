"""Pure-data config for the Blender asset validator (drive24/w19.md section 4).

No bpy import: unit-testable under system python3. Python 3.10 compatible
(portable Blender 4.0.2 embeds 3.10.13; apt build embeds 3.12 -- floor is 3.10).
"""
from __future__ import annotations

BUDGETS = {
    #            tris    mats tex_cap  tex_count glb_ship_bytes bones  uv1_required
    "hero":     dict(tris=9500,  mats=3, tex=1024, tex_n=2, glb=2_500_000, bones=40, uv1=False),
    "npc":      dict(tris=4200,  mats=2, tex=512,  tex_n=2, glb=1_200_000, bones=28, uv1=False),
    "vehicle":  dict(tris=18000, mats=4, tex=1024, tex_n=2, glb=3_000_000, bones=12, uv1=True),
    "cycle":    dict(tris=6000,  mats=4, tex=1024, tex_n=2, glb=3_000_000, bones=12, uv1=True),
    "scooter":  dict(tris=9000,  mats=4, tex=1024, tex_n=2, glb=3_000_000, bones=12, uv1=True),
    "landmark": dict(tris=15000, mats=4, tex=1024, tex_n=3, glb=4_000_000, bones=0,  uv1=True),
    "house":    dict(tris=3500,  mats=2, tex=512,  tex_n=1, glb=1_000_000, bones=0,  uv1=True),
    "prop":     dict(tris=800,   mats=1, tex=256,  tex_n=1, glb=256_000,   bones=0,  uv1=False),
    "foliage":  dict(tris=1500,  mats=2, tex=512,  tex_n=1, glb=512_000,   bones=0,  uv1=False),
}
# vehicle lower bound advisory: WARN below 4000 tris on vehicle = likely box-without-detail
VEHICLE_TRIS_LOW_WARN = 4000

ENVELOPE_M = {  # (min_height, max_height, max_width) metres, WARN outside
    "hero": (1.6, 1.9, 1.2), "npc": (1.5, 1.95, 1.2),
    "vehicle": (1.2, 3.2, 7.0), "cycle": (0.9, 1.4, 2.2), "scooter": (1.0, 1.5, 2.4),
    "landmark": (3.0, 20.0, 30.0), "house": (2.5, 12.0, 14.0),
    "prop": (0.02, 2.5, 2.5), "foliage": (0.2, 15.0, 12.0),
}

SCENE_GATE = dict(max_tris_visible=300_000, max_draws_avg=130, max_draws_max=150,
                  max_vram_bytes=96 * 1024 * 1024,
                  max_ship_glb_total_dakghar_slice=25_000_000)

# Socket names are API; runtime binds by name, never index.
SOCKETS_REQUIRED = {
    "vehicle": ["skt_whl_fl", "skt_whl_fr", "skt_whl_rl", "skt_whl_rr", "skt_steer_pivot",
                "skt_seat", "skt_entry_l", "skt_ik_hand_l", "skt_ik_hand_r",
                "skt_ik_foot_l", "skt_ik_foot_r", "skt_vfx_exhaust",
                "skt_light_head", "skt_light_tail"],
    "cycle":   ["skt_whl_f", "skt_whl_r", "skt_steer_pivot", "skt_seat", "skt_entry_l",
                "skt_ik_hand_l", "skt_ik_hand_r", "skt_ik_foot_l", "skt_ik_foot_r",
                "skt_light_head"],
    "scooter": ["skt_whl_f", "skt_whl_r", "skt_steer_pivot", "skt_seat", "skt_entry_l",
                "skt_ik_hand_l", "skt_ik_hand_r", "skt_ik_foot_l", "skt_ik_foot_r",
                "skt_vfx_exhaust", "skt_light_head", "skt_light_tail"],
    "hero":    ["skt_hand_l", "skt_hand_r", "skt_head", "skt_satchel",
                "skt_vfx_dust_foot_l", "skt_vfx_dust_foot_r"],
    "npc":     ["skt_hand_l", "skt_hand_r", "skt_head"],
    "landmark": ["skt_entry_main", "skt_sign"],  # + prefix rules below
    "house":   ["skt_entry_main"],
    "prop":    [],      # skt_grip required iff scene prop rrd_carryable=True
    "foliage": [],
}
SOCKET_PREFIX_REQUIRED = {"landmark": ["skt_door_pivot_", "skt_light_"]}  # >=1 of each
SOCKETS_OPTIONAL_PREFIXES = ("skt_entry_r", "skt_cargo", "skt_horn", "skt_jiggle_",
                             "skt_tow", "skt_back", "skt_npc_spawn_", "skt_counter",
                             "skt_vfx_", "skt_light_", "skt_door_pivot_", "skt_grip")

BONES_APPROVED = {"root", "hips", "spine", "chest", "neck", "head",
                  "shoulder_l", "shoulder_r", "upperarm_l", "upperarm_r",
                  "forearm_l", "forearm_r", "hand_l", "hand_r",
                  "thigh_l", "thigh_r", "shin_l", "shin_r", "foot_l", "foot_r",
                  "toe_l", "toe_r", "satchel", "gamchha_1", "gamchha_2", "gamchha_3"}
# vehicle-class armature bones must match ^jiggle_[a-z0-9_]+$ instead
VEHICLE_CLASSES = {"vehicle", "cycle", "scooter"}
NONMANIFOLD_FAIL_CLASSES = {"hero", "npc", "vehicle", "cycle", "scooter", "landmark"}
RIG_REQUIRED_CLASSES = {"hero", "npc"}
# instanced at scene gate: draws counted once regardless of instances_planned
INSTANCED_CLASSES = {"house", "prop", "foliage"}

ACTIONS_APPROVED = {"idle", "walk", "run", "sit_drive", "enter", "exit", "carry", "wave"}
ACTIONS_ROOT_MOTION_OK = {"enter", "exit"}
ACTIONS_LOOP = {"idle", "walk", "run"}
