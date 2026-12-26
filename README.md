# Skillinabox

<p align="center">
  <img src="src-tauri/icons/icon.png" alt="Skillinabox app icon" width="160">
</p>

Cross-platform desktop manager for installing, enabling, disabling, updating, inspecting, and uninstalling AI Agent skills on **Windows** and **Linux**, built with **Tauri v2**, **React**, **TypeScript**, **Tailwind CSS**, and **Rust**.

Designed with a high-density **Solarized Dark** interface (`#002b36` / `#073642` surfaces, `#eee8d5` / `#93a1a1` typography, `#2aa198` active accent, `#b58900` warning/update accent).

---

## Features

- **OS-Aware Agent Paths Registry (`src-tauri/src/paths.rs`)**
  - Detects and persists target skill directories in `agent-paths.json` inside the Tauri app config directory using atomic writes.
  - Built-in defaults for **Antigravity**, **Codex**, **Claude Code**, and **Generic (`.agents/skills`)** across Linux (`~/.config` / `$XDG_CONFIG_HOME` / project root) and Windows (`%USERPROFILE%`), plus custom agent paths.
- **Skill Scanner & `SKILL.md` Inspector (`src-tauri/src/scanner.rs`)**
  - Scans enabled agent directories and `.disabled` folders, parses YAML frontmatter (`name`, `description`, `version`) with UTF-8 BOM stripping and `\r\n` → `\n` normalization in memory.
  - Detects deployment link mode (`copy`, `junction`, `symlink`, `unknown`), flags missing `SKILL.md` manifests, and marks duplicate skill names across enabled agents as `conflict`.
  - Slide-over inspector (`InspectorDrawer`) displays parsed frontmatter, directory file tree (skipping `.git` and `node_modules`), and read-only `SKILL.md` preview.
- **Installer & Lifecycle Engine (`src-tauri/src/installer.rs`)**
  - **Git install (`install_from_git`)**: validates HTTPS/SSH URLs, clones via system `git --depth 1` with interactive prompts disabled (`GIT_TERMINAL_PROMPT=0`, `GIT_SSH_COMMAND="ssh -o BatchMode=yes"`), and supports monorepo subfolder (`subpath`) and branch/tag extraction.
  - **Local folder & `.zip` install (`install_from_local`)**: uses native folder/file pickers (`@tauri-apps/plugin-dialog`) and pure-Rust ZIP extraction with Zip Slip path-traversal protection.
  - **Deployment modes**: `copy` (default, safest across all filesystems) and `junctionOrSymlink` (central store under app data dir with POSIX symlinks on Linux and `symlink_dir` → `mklink /J` NTFS directory junction fallback on Windows).
  - **Lifecycle actions**: enable/disable toggles (`toggle_skill` via atomic same-volume moves into `.disabled/`), source updates (`update_skill`), and guarded uninstalls (`uninstall_skill`) with rollback on partial multi-agent deploy failures.
- **Atomic Lockfile (`src-tauri/src/lockfile.rs`)**
  - Tracks installed skills, sources, subpaths, commit/version metadata, deployment modes, and target agents in `skills-lock.json` via same-directory temporary file writes (`*.json.tmp` → `sync_all` → `rename`).

---

## Prerequisites

- **Node.js** (v20+ recommended) and **npm**
- **Rust** toolchain via [rustup](https://rustup.rs/) (`rustc >= 1.77.2` required for Tauri v2)
- **Git** on `PATH` (optional for local/ZIP installs; required for Git repository installs and updates)

### Linux (Ubuntu 24.04 / Linux Mint 22.x / Debian)

Install Tauri v2 WebKitGTK and system tray dependencies:

```bash
sudo apt update
sudo apt install -y \
  libwebkit2gtk-4.1-dev \
  libayatana-appindicator3-dev \
  build-essential \
  curl \
  wget \
  file \
  libxdo-dev \
  libssl-dev \
  librsvg2-dev
```

### Windows (Windows 10 / 11)

- **Microsoft Visual Studio C++ Build Tools** (Desktop development with C++ / MSVC)
- **WebView2 Runtime** (pre-installed on Windows 11; available from Microsoft for Windows 10)

---

## Local Development

```bash
# 1. Install frontend dependencies
npm install

# 2. Launch the Tauri desktop app in dev mode (Vite on port 1420 + Rust backend)
npm run tauri dev
```

To verify frontend types/bundle and Rust compilation independently:

```bash
# Frontend TypeScript check + Vite production build
npm run build

# Rust backend check
cd src-tauri && cargo check
```

---

## Release Builds

`src-tauri/tauri.conf.json` configures bundle targets for Linux (`.deb`, `.AppImage`) and Windows (`.msi`, NSIS `.exe`):

```bash
npm run tauri build
```

Generated installers are written under `src-tauri/target/release/bundle/`.

For automated multi-platform releases, configure a GitHub Actions workflow under `.github/workflows/` triggered on version tags (`v*`, e.g., `git tag v0.1.0 && git push origin v0.1.0`) running `tauri-apps/tauri-action` on `ubuntu-22.04` / `ubuntu-24.04` and `windows-latest`.

---

## Security & Portability Notes

- **Minimum Tauri Capabilities**: `src-tauri/capabilities/default.json` (`skillinabox-default`) grants only `core:default`, `dialog:allow-open`, and `opener:default` to the `main` window. No frontend `fs` permissions are exposed; all filesystem reads, scans, and writes run inside validated Rust commands.
- **Zip Slip & Path Safety**: ZIP extraction validates every entry with `enclosed_name()`, rejects symlinks inside archives, and verifies canonical target paths stay within the staging root. `toggle_skill` and `uninstall_skill` refuse to operate outside configured agent skill roots.
- **Non-Interactive Git**: Git subprocesses disable terminal prompts and enable SSH batch mode so private repositories without configured credential helpers or SSH keys fail fast instead of hanging.
- **Binary Asset Integrity**: Line-ending normalization (`\r\n` → `\n`) is performed only in memory when parsing `SKILL.md` frontmatter; files on disk are copied byte-for-byte.
- **Windows Junction Caveats**: `junctionOrSymlink` falls back to NTFS directory junctions (`mklink /J`) when unprivileged symlinks are disallowed. NTFS junctions are **not** supported on UNC/SMB network paths (`\\server\share`) or non-NTFS volumes (FAT32/exFAT); use `copy` mode for those locations.

---

## License

Released under the [MIT License](LICENSE). Copyright © 2026 Pronay Kumar Sarkar.
