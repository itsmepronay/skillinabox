## Summary
Describe what this PR changes and why.

## Changes
- [ ] Frontend (`src/`)
- [ ] Rust Backend (`src-tauri/src/`)
- [ ] Docs / Config

## Verification
- [ ] `npm run build` (`tsc && vite build`) passes with 0 errors
- [ ] `cd src-tauri && cargo check` passes with 0 errors and 0 warnings
- [ ] Tested on Linux and/or Windows (note which OS was tested below)

## Security & Portability Checklist
- [ ] No new frontend `fs` permissions added to `src-tauri/capabilities/default.json`
- [ ] Any updated Rust commands/structs match `src/lib/skillinabox.ts`
- [ ] Binary assets inside skill directories are not modified during reads/copies
