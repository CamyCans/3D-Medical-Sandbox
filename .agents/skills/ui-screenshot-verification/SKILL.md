---
name: ui-screenshot-verification
description: >-
  Capture reliable, unclipped headless browser screenshots for UI verification
  on mobile and desktop viewports, avoiding the Windows OS minimum window width bug.
---

# UI Screenshot Verification Skill

This skill explains how to reliably take visual verification screenshots of web applications on Windows without clipping or layout distortion.

## The Problem on Windows
When invoking Microsoft Edge or Google Chrome CLI directly via:
```powershell
msedge --headless --screenshot=out.png --window-size=412,915 http://localhost:8080
```
On Windows OS, desktop windows are constrained by the Win32 window manager's minimum width (`SM_CXMIN` = 496px). The browser lays out the DOM at 496px, but `--screenshot` clips the resulting image to the specified 412px, trimming off the rightmost ~84 pixels and falsely appearing as a broken/overflowing layout.

## The Solution: CDP Device Emulation
By connecting to the Chrome DevTools Protocol (CDP) and issuing `Emulation.setDeviceMetricsOverride`, the browser simulates a genuine mobile device (viewport width, touch events, device scale factor 2x/3x) unconstrained by OS window geometry.

## Using the Helper Script

The repository includes a standalone Python utility requiring only standard library Python (no external dependencies):

### 1. Mobile Portrait View (e.g. 412x915, iPhone/Android)
```powershell
python .agents/skills/ui-screenshot-verification/scripts/capture_screenshot.py "http://localhost:8080" "screenshot_mobile.png" --width 412 --height 915
```

### 2. Desktop View (e.g. 1200x850)
```powershell
python .agents/skills/ui-screenshot-verification/scripts/capture_screenshot.py "http://localhost:8080" "screenshot_desktop.png" --width 1200 --height 850 --desktop
```

## Parameters:
- `url`: Full URL to render (e.g. `http://localhost:8080`).
- `output`: Target PNG image path (e.g. `screenshot.png` or path in the artifact directory).
- `--width`: Viewport width in CSS pixels (default: `412`).
- `--height`: Viewport height in CSS pixels (default: `915`).
- `--desktop`: Flag to disable mobile emulation flags and use deviceScaleFactor 1.
- `--transparent`: Flag to capture with transparent background.
- `--wait-selector`: Optional CSS selector to wait for before taking the screenshot (prevents blank captures of asynchronous fetch data).

## Inspecting the Output:
View the resulting screenshot with the image viewer or read tool to inspect layout alignment and visual presentation before reporting back to the user.
