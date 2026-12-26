# Contributing to Skillinabox

Thank you for contributing to Skillinabox. Please keep changes focused, cross-platform (Windows & Linux), and aligned with the existing Tauri v2 + React + Rust architecture.

## Development Workflow

1. Fork the repository and create a branch from `main`.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the desktop app locally:
   ```bash
   npm run tauri dev
   ```

## Required Checks Before Opening a PR

Run both the frontend and Rust checks and confirm **0 errors and 0 warnings**:

```bash
# TypeScript typecheck + Vite production build
npm run build

# Rust backend compile check
cd src-tauri && cargo check
```

## Pull Request Scope Rules

- **Keep PRs scoped to one concern** (e.g., a single bug fix, UI improvement, or Rust backend module change).
- **Preserve capability minimalism**: Do not add frontend `fs` permissions to `src-tauri/capabilities/default.json`. All filesystem access must stay inside validated Rust `#[tauri::command]` functions.
- **Keep TypeScript and Rust contracts synchronized**: Any change to a `#[tauri::command]` signature or `#[serde(rename_all = "camelCase")]` struct in `src-tauri/src/` must be reflected in `src/lib/skillinabox.ts`.
- **Maintain cross-platform behavior**: Guard Windows-only (`#[cfg(windows)]`) and Unix-only (`#[cfg(unix)]`) code cleanly, avoid modifying binary assets inside skill folders, and do not introduce interactive shell/Git prompts.
- **Stick to Solarized Dark design tokens**: Use the CSS custom properties and Tailwind `@theme` tokens defined in `src/index.css` rather than ad-hoc hex colors.
