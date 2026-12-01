---
name: ui-check
description: Screenshot a UI change in the running app before reporting it done. Use after any change to a component, style or layout in src/.
---

# UI check

A UI change is done when you have seen it in the browser and the screenshot shows what the issue asked for.

1. **Start the app**: `npm run dev` with `run_in_background`; read the local URL from its output (usually `http://localhost:5173`). Reuse a dev server that is already running.
2. **Open it**: load the `claude-in-chrome` skill, then open the URL in a new tab.
3. **Sign in**: the app needs a Supabase sign-in, and the session persists per origin. If the sign-in form shows, ask the user to sign in once in that tab and wait; never type their password.
4. **Reach the screen**: navigate to the screen you changed. For CSV import, click **Import CSV**, `find` the hidden file input, and pass its ref to `file_upload` with the absolute path of `tests/fixtures/csv/nordea.csv` or `revolut.csv`; never click the input (it opens a native picker). Success shows "Found N transactions". These fixtures cover a BOM, semicolons, decimal commas, a quoted comma, a same-day repeat amount, top-ups and exchanges.
5. **Check**: screenshot at the window width the user works at, and at about 1000px if the change touches layout. Compare against each visual point in the issue (widths, colours, alignment, what is visible without scrolling). Fix and repeat until every point holds.
6. **Hand off**: attach or describe the final screenshot. Name any point you could not check and why.

Stop before the import's final insert: the dev server talks to the production database.
