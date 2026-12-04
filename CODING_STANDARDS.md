# Coding standards

## Comments

- A comment explains how the code works to a reader who has never seen the issue tracker. Issue numbers, feature codes, ADR and glossary pointers belong in commit messages and PR bodies; the test catches those.
- Describe the code as it is. History words ("now", "no longer", "used to", "until X lands", "fixed the bug where") describe a change, not the code; rewrite them as a plain statement of behaviour.
- A `shortcut:` comment names the limit and the condition that would justify upgrading, never a ticket.

## Reuse

## Database

- Schema changes are new files in `supabase/migrations`; a migration already on `main` is never edited.
- Tables go in `public` with `id bigint generated always as identity primary key`, and get `select public.add_owner_rule('public.<table>')` right after `create table` (adds `owner_id`, RLS `owner_id = auth.uid()`, grants to `authenticated` only). A pgTAP test fails any `public` table without it.
- The app and scripts reach data only through functions in the `api` schema, left `security invoker` so RLS applies.
- Every `api` function has a pgTAP test in `supabase/tests/database`.

## Spec

- Behaviour that departs from the issue (a feature it put out of scope, a different default) is either removed or recorded as a comment on the issue. A PR body states defaults and rules only after checking them against the code.

## Styling

## Review output

Each finding gives:

- **Rule**: the line from this file, or the quote from the issue, that the code breaks.
- **Example**: the file and line, plus the input or state that shows the problem.
- **Impact**: what goes wrong for the user or the data.
- **Action**: the change that fixes it.

## Language level
