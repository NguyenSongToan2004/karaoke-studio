---
name: project-workflow
description: Standard workflow for updating PLAN.md, PROGRESS_LOG.md, and verifying builds after completing tasks.
---

# Project Workflow Skill

## Before Starting a Task
1. Read `PLAN.md` to confirm the active phase and task.
2. Check `PROGRESS_LOG.md` for any known issues or decisions from previous sessions.

## After Completing a Task
1. Run verification:
   - Backend: `python -m py_compile app/main.py` or `pytest`.
   - Frontend: `npm run build` to ensure zero TypeScript/Vite errors.
2. Mark completed items `[x]` in `PLAN.md`.
3. Append a concise dated entry to `PROGRESS_LOG.md` listing what changed and the next logical step.
