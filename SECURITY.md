# Security Policy

## Supported Versions

Security fixes are applied to the latest release on the `main` branch.

## Reporting a Vulnerability

If you discover a security vulnerability in Skillinabox (such as path traversal, Zip Slip bypass, command injection, or unintended file deletion), please **do not** open a public GitHub issue.

Instead, report it privately via GitHub Security Advisories on the repository (`Security` → `Advisories` → `Report a vulnerability`), including:

- Affected OS and version (Windows / Linux)
- Steps to reproduce or a minimal proof-of-concept
- Potential impact and any suggested remediation

We will acknowledge receipt and coordinate a fix before public disclosure.

## Built-In Security Guardrails

Skillinabox enforces the following guardrails by design:

- **Restricted Tauri Capabilities**: `src-tauri/capabilities/default.json` grants only `core:default`, `dialog:allow-open`, and `opener:default`. Frontend code has no direct filesystem access.
- **Path-Traversal & Root Boundaries**:
  - ZIP extraction (`src-tauri/src/installer.rs`) uses `enclosed_name()`, verifies canonical destination prefixes, and rejects symlink entries inside untrusted archives.
  - Git `subpath` inputs reject absolute paths, drive prefixes, and `..` traversal components, and verify the resolved subpath stays inside the cloned repository root.
  - `toggle_skill` and `uninstall_skill` canonicalize target parents and refuse to modify or delete paths outside configured agent skill roots.
- **Non-Interactive & Injection-Safe Git Execution**:
  - Repository URLs must use `https://`, `ssh://`, or `git@host:path`, cannot start with `-`, and are passed after `--`.
  - `GIT_TERMINAL_PROMPT=0` and `GIT_SSH_COMMAND="ssh -o BatchMode=yes"` prevent interactive credential prompts from hanging background commands.
- **Safe Link Removal**: Removing a POSIX symlink or Windows NTFS directory junction removes the link itself without recursing into its target directory.
