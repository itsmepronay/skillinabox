---
name: "Skillinabox Solarized Utility"
description: "Dense, utilitarian Solarized Dark design system for Skillinabox, a cross-platform AI Agent skill manager built for Tauri v2."
---

# Skillinabox Design System

## Overview

Skillinabox is a sleek, utilitarian desktop application for installing, enabling, disabling, updating, and uninstalling AI Agent skills across Windows and Linux. The interface is built for engineers and power users who value high information density, keyboard-friendly scannability, and zero visual fluff.

Drawing directly from Solarized Dark ergonomics, the system pairs deep slate-teal surfaces (`#002b36` and `#073642`) with crisp sand-white typography (`#eee8d5`) and muted slate-gray metadata (`#93a1a1`). Muted cyan (`#2aa198`) signals active links, enabled toggles, and primary actions, while amber (`#b58900`) calls out available updates. Every component maps cleanly to React + Tailwind CSS in a Tauri v2 desktop shell, with minimal chrome and crisp 1px structural borders.

## Colors

The palette preserves Solarized Dark's low-glare contrast hierarchy, keeping surfaces deep and cool while reserving high-saturation accents strictly for interactive states and status signals.

- **Surface & Background (`#002b36` / `#073642`):** Deep teal-slate canvas with stepped container tiers for the 240px sidebar, top bar, cards, and modal drawers.
- **Foreground (`#eee8d5` / `#93a1a1`):** Warm sand off-white for primary labels and descriptions; cool slate for secondary paths, timestamps, and inactive states.
- **Primary Accent (`#2aa198`):** Solarized cyan for enabled skill toggles, active navigation indicators, and primary CTAs (`+ Install Skill`).
- **Update & Warning (`#b58900`):** Solarized amber for out-of-date badges, update buttons, and pending lockfile diffs.
- **Semantic Status:** Solarized green (`#859900`) for healthy agent paths and git-ready status; Solarized red (`#dc322f`) for broken symlinks, conflicts, and destructive uninstall actions.

```yaml
colors:
  background: "#002b36"
  on-background: "#eee8d5"
  surface: "#002b36"
  on-surface: "#eee8d5"
  surface-container-low: "#04303c"
  surface-container: "#073642"
  surface-container-high: "#0c404d"
  surface-container-highest: "#124c5b"
  on-surface-variant: "#93a1a1"
  outline: "#586e75"
  outline-variant: "#164653"
  primary: "#2aa198"
  on-primary: "#002b36"
  primary-container: "#0d4a49"
  on-primary-container: "#89f5ea"
  secondary: "#b58900"
  on-secondary: "#002b36"
  secondary-container: "#3f2e00"
  on-secondary-container: "#ffdf9b"
  success: "#859900"
  on-success: "#002b36"
  success-container: "#203600"
  on-success-container: "#c8e655"
  error: "#dc322f"
  on-error: "#ffffff"
  error-container: "#4f1110"
  on-error-container: "#ffb4ab"
```

## Typography

A technical three-role font system: **Schibsted Grotesk** for crisp, geometric UI headings and section titles; **Lato** for high-legibility body descriptions and form labels; and **Source Code Pro** for skill identifiers, file system paths, commit hashes, and JSON lockfile diffs. All numeric counters and metric strips use `tabular-nums`.

```yaml
typography:
  headline-lg:
    fontFamily: "Schibsted Grotesk"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "Schibsted Grotesk"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.1px
  headline-sm:
    fontFamily: "Schibsted Grotesk"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-md:
    fontFamily: "Lato"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 19px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Lato"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 17px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Lato"
    fontSize: 13px
    fontWeight: 700
    lineHeight: 18px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Lato"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Lato"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 17px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Source Code Pro"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 15px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop-first application shell targeting a `1440x900` viewport. A fixed `240px` left sidebar anchors primary navigation, target agent filters, and the bottom Git status pill. The main workspace pairs a `56px` sticky top utility bar with a `16px`-padded scrollable content region using a 2-column responsive CSS grid (`gap: 12px`) for skill cards and full-width data tables for path registries. A strict `4px` base grid keeps dense developer controls aligned.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 20px
  page-margin: 20px
```

## Elevation & Depth

Skillinabox uses **low-contrast 1px outlines** and **tonal surface stepping** instead of heavy drop shadows. The canvas sits at `surface` (`#002b36`), while the sidebar, header, and skill cards step up to `surface-container` (`#073642`) bounded by `1px solid outline-variant` (`#164653`). Interactive hover states step to `surface-container-high` (`#0c404d`). Modal drawers use a dark scrim with a crisp `1px` border and subtle ambient shadow to separate from the workspace behind them.

## Shapes

Sharp, utilitarian radii keep the interface feeling like a native desktop developer tool rather than a consumer web app. Cards and inputs use `6px` (`DEFAULT`), compact badges and monospace pills use `4px` (`sm`), and status dots or toggle tracks use `9999px` (`full`).

```yaml
rounded:
  sm: 4px
  DEFAULT: 6px
  md: 8px
  lg: 10px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are immediate and mechanical. Toggle switches, filter chips, and hover highlights complete within `100ms` using `ease-out`. Drawers and modal sheets enter in `180ms` with a crisp deceleration curve. Nothing bounces or loops.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 120ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Direct, technical, and concise. Avoid marketing adjectives or conversational filler.
- **Capitalization:** Title Case for navigation items, button labels, and modal headers; sentence case for 1-line skill descriptions and helper hints.
- **Terminology:** Use "Skill" (not "Plugin" or "Extension"), "Agent" (not "Client" or "IDE"), "Junction / Symlink" for linked deployments, and "Tracked" for lockfile-managed entries.
- **Action Labels:** Imperative verb phrases (`Scan Now`, `+ Install Skill`, `Inspect SKILL.md`, `Auto-Detect Paths`, `Confirm & Deploy`).
- **Numbers & Identifiers:** Always use `tabular-nums` for counts and monospace (`font-mono`) for commit hashes (`a4f9c12`), versions (`v1.4.2`), and OS paths (`~/.config/antigravity/skills`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Toggle** → `@components/toggle.html` — `toggle-standard`, `toggle-label`, `toggle-description`

## Do's and Don'ts

- **Do** keep chrome minimal with crisp `1px` borders and dense, scannable rows.
- **Do** render all file paths, commit hashes, and skill IDs in `Source Code Pro` (`font-mono`).
- **Don't** add marketing hero banners, decorative gradients, or heavy drop shadows.
- **Don't** use pure `#000000` backgrounds or generic Tailwind colors outside the Solarized Dark token palette.
