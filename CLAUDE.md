## Agent skills

When reporting information to me, be extremely concise and sacrifice grammar for the sake of concision.

### Issue tracker

GitHub Issues (`gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: root `GLOSSARY.md` + `docs/adr/`. See `docs/agents/domain.md`.

### Releases

Version bumps, release tags and Android release builds: `docs/agents/releases.md`. Every PR gets one label: `release:major`, `release:minor`, `release:patch` or `release:none`.

### Workflow

- Edit files with Edit/Write. Shell scripts (heredocs, `sed`, `python`, `node -e`) mangle quotes, backslashes and line endings.
- After committing ticket work, push the branch. Push before closing an issue whose comment cites a commit.
- While iterating, `npm run check:fast` (formats changed files; no type checker yet); `npm run check` once before committing.
- Reviewing a diff: `CODING_STANDARDS.md`.
- Every pull request adds or extends its entry at the top of `NEWS.md` (same format as the existing entries) before it is pushed, and again when later commits change what it does. CI fails a PR that leaves `NEWS.md` untouched.
