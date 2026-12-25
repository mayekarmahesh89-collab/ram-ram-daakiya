# QA session — FAIL

- exit: 1
- configured minutes: 1 (budget 60s, played 69.7s, wall 239.2s)
- url: http://127.0.0.1:63599/?debug=1
- chrome: C:\Users\ratin\AppData\Local\ms-playwright\chromium-1260\chrome-win64\chrome.exe
- input: playwright.page.keyboard reachedGame=true trusted=true
- viewport: 1280x720
- dist: C:\Users\ratin\AppData\Local\hermes\cache\scratch\rrd\rebuild\dist
- started: 2026-12-25T13:32:15.390Z
- report: C:\Users\ratin\AppData\Local\hermes\cache\scratch\rrd\rebuild\tools\qa\reports\session.md

## Checks

| id | status | detail |
| --- | --- | --- |
| raf_unpumped | pass | frames 2 -> 48 fps=10 with zero beginFrame/screenshot pumps |
| input_reaches_listener | pass | bubble window keydown saw trusted KeyW via page.keyboard; focus=true active=BODY |
| hero_moved | pass | max displacement from spawn 5.41m (spawn -16.2,54 final -16.1,48.8) |
| keys_cleared_on_blur | pass | method=second-tab did not emit blur; window.blur() + dispatched Event(blur) because window.blur() did not show #focus-resume preMove=0.45m during=0.00m kmh=0.1 overlay=flex hidden=false focus=true blurEvent=true |
| click_to_resume | pass | overlayWasUp=true click=true overlayAfter=none afterClickMove=0.95m |
| parcel_pickup | fail | attempt=2 arrived=true walkDist=0.320156211871642 faceDeg=null pickup=idle carrying=false d=0.84 hud=On footDrive127+walkfix · U controls · J diary0 km/h↑Parcel uthao — Dakghar2mIzzatShor₹0WASD chalo · Shift daud · T baat · E parcel/gaadi ·  |
| parcel_drop | fail | cannot drop: parcel was never picked up |
| diary_opened | fail | not run |
| vehicle_acquired | fail | enterBlocked until parcel is carried; 1 not sent |
| drove | fail | skipped |
| vehicle_switched | fail | skipped |
| canvas_resized | pass | 1280x720 css 1280x720 |
| depth_shader | fail | swiftshader default before=2 after=0; shadow0 before=0 after=0; THREE.WebGLProgram: Shader Error 0 - VALIDATE_STATUS false Material Name: Material Type: MeshDepthMaterial Program Info Log:  |
| no_console_errors | fail | 1 unique error(s); errnote=none |
| no_failed_requests | fail | 1 failed request(s) listed below |

## Input probe

```
{
  "method": "playwright.page.keyboard",
  "reachedGame": true,
  "trusted": true,
  "alternativesTried": [
    "removed 1 leaked window capture keydown listener(s) that stopImmediatePropagation after title dismiss; retried page.keyboard"
  ],
  "boot": {
    "frames": 48,
    "fps": 10,
    "framesAtFirst": 2,
    "rafOk": true,
    "x": -16.2,
    "z": 54
  },
  "titleDismiss": {
    "clicked": true,
    "stillUp": false
  },
  "captureRelease": [
    {
      "removed": 1,
      "swallow": {
        "code": "KeyW",
        "trusted": true,
        "target": "BODY",
        "title": false,
        "t": 32417.100000023842
      },
      "bubble": 0,
      "title": false
    },
    {
      "removed": 0,
      "swallow": null,
      "bubble": 1,
      "title": false
    }
  ],
  "firstAttempt": {
    "dist": 1.005,
    "reached": true,
    "tail": [
      {
        "type": "keydown",
        "code": "KeyW",
        "key": "w",
        "trusted": true,
        "repeat": false,
        "capture": true,
        "stopped": false,
        "target": "BODY",
        "active": "BODY",
        "hasFocus": true,
        "hidden": false
      },
      {
        "type": "keydown",
        "code": "KeyW",
        "key": "w",
        "trusted": true,
        "repeat": false,
        "capture": false,
        "stopped": false,
        "target": "BODY",
        "active": "BODY",
        "hasFocus": true,
        "hidden": false
      },
      {
        "type": "keyup",
        "code": "KeyW",
        "key": "w",
        "trusted": true,
        "repeat": false,
        "capture": false,
        "stopped": false,
        "target": "BODY",
        "active": "BODY",
        "hasFocus": true,
        "hidden": false
      },
      {
        "type": "keydown",
        "code": "KeyW",
        "key": "w",
        "trusted": true,
        "repeat": false,
        "capture": true,
        "stopped": false,
        "target": "BODY",
        "active": "BODY",
        "hasFocus": true,
        "hidden": false
      },
      {
        "type": "keydown",
        "code": "KeyW",
        "key": "w",
        "trusted": true,
        "repeat": false,
        "capture": true,
        "stopped": false,
        "target": "BODY",
        "active": "BODY",
        "hasFocus": true,
        "hidden": false
      },
      {
        "type": "keydown",
        "code": "KeyW",
        "key": "w",
        "trusted": true,
        "repeat": false,
        "capture": false,
        "stopped": false,
        "target": "BODY",
        "active": "BODY",
        "hasFocus": true,
        "hidden": false
      }
    ],
    "focus": true,
    "active": "BODY",
    "title": false,
    "fps": 60,
    "frames": 252
  },
  "focus": {
    "hasFocus": true,
    "active": "BODY",
    "hidden": false
  }
}
```

## Console errors

- (x2) Failed to load resource: the server responded with a status of 404 (Not Found) @ http://127.0.0.1:63599/favicon.ico

## Console warnings

- (x1) seeded vehicle relocated pickup -3 51 -> -1.9393398282201786 52.06066017177982 1.5m prop @ http://127.0.0.1:63599/assets/index-CT61BCwX.js:4695
- (x1) seeded vehicle relocated bus 22 -54 -> 22 -57 3.0m prop @ http://127.0.0.1:63599/assets/index-CT61BCwX.js:4695
- (x1) seeded vehicle relocated ttruck -45 -70 -> -43.93933982822018 -71.06066017177982 1.5m prop @ http://127.0.0.1:63599/assets/index-CT61BCwX.js:4695
- (x1) house front-door tri cut: wall dropped 5 @ http://127.0.0.1:63599/assets/index-CT61BCwX.js:4108

## Failed requests

- 404 x2 http://127.0.0.1:63599/favicon.ico — console

## Depth shader

BLOCKER on SwiftShader, not on this session's ANGLE D3D11 browser. Session launch uses --use-angle=d3d11 and did not log MeshDepthMaterial VALIDATE_STATUS (before-title=0, after-title=0). Same chromium-1260 with --use-gl=swiftshader, ?debug=1: before-title=2 after-title=0, shadowType=pcf. ?shadow=0 on that SwiftShader binary: shadowType=off, shader errors before=0 after=0 (title dismissed=false). Control, three r170, stock MeshDepthMaterial plus an animal-style onBeforeCompile depth material, shadow map on: no shader error and glError 0 on swiftshader and on Chrome ANGLE (AMD Radeon 860M D3D11). The game on that Chrome binary also did not emit it. Classification: SwiftShader VALIDATE_STATUS false on the game shadow depth program, empty Program Info Log. Not a stock MeshDepthMaterial compile failure. Not reproduced on normal Chrome. shadow=0 removes the pass and the error on this binary. Not a clean run.

Before title:

none

After title click:

none

Probe swiftshader-default-shadow debug=1
```
THREE.WebGLProgram: Shader Error 0 - VALIDATE_STATUS false

Material Name: 
Material Type: MeshDepthMaterial

Program Info Log: 


```
```
THREE.WebGLProgram: Shader Error 1282 - VALIDATE_STATUS false

Material Name: 
Material Type: MeshDepthMaterial

Program Info Log: 


```

Probe swiftshader-shadow0 debug=1&shadow=0
no shader console

## Actions

- ok alt-tab/blur and click-to-resume: method=second-tab did not emit blur; window.blur() + dispatched Event(blur) because window.blur() did not show #focus-resume preMove=0.45m during=0.00m kmh=0.1 overlay=flex hidden=false focus=true blurEvent=true \| overlayWasUp=true click=true overlayAfter=none afterClickMove=0.95m
- FAIL walk and pick up parcel: attempt=2 arrived=true walkDist=0.320156211871642 faceDeg=null pickup=idle carrying=false d=0.84 hud=On footDrive127+walkfix · U controls · J diary0 km/h↑Parcel uthao — Dakghar2mIzzatShor₹0WASD chalo · Shift daud · T baat · E parcel/gaadi · 
- FAIL interact (T): no parcel in hand; T not treated as a drop
- FAIL open diary (J): not run
- FAIL acquire vehicle (1): enterBlocked until parcel is carried; 1 not sent
- FAIL drive: skipped
- FAIL switch vehicle: skipped
- FAIL drop parcel at Amro: cannot drop: parcel was never picked up

## Notes

- rAF is the page's own scheduler. This harness does not call HeadlessExperimental.beginFrame and does not pump screenshots to tick the sim.
- Keys go through Playwright page.keyboard (trusted Input events with focus emulation). Raw CDP Input.dispatchKeyEvent and page.evaluate KeyboardEvent are not used to drive the game.
- Fresh context, so the opening plays from the title gate. No gameplay source is patched.
- Blur/alt-tab is a second tab brought to front, then window.blur() if headless did not emit blur. It is not an OS Alt-Tab.
- If the title card is click-dismissed, its capture keydown listener is not removed by the build and keeps calling stopImmediatePropagation. The harness removes that leaked listener, then continues with page.keyboard. It does not inject a synthetic KeyboardEvent into the game listener.
- Vehicle switch is blocked until the Dakghar parcel is carried (opening.enterBlocked). Diary J is blocked while opening.suppressHud (wake/ramesh/pickup).
- Cause: after click-dismiss, title-gate keeps a window capture keydown that always calls stopImmediatePropagation. page.keyboard events are trusted and focused (target BODY, hasFocus true) but never reach the game bubble listener. Working alternative: remove that leaked capture listener, then page.keyboard. Movement counts only if the bubble listener receives the trusted key and __state position changes. No synthetic KeyboardEvent was sent to the game listener.
