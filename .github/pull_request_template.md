## Summary

- 

## Scope and impact

- [ ] UI only
- [ ] API/server behavior
- [ ] Database/schema/migration (explain below)
- [ ] Accounting, inventory, or costing behavior (explain below)
- [ ] POS behavior (explicitly required and tested)
- [ ] Localization / RTL / LTR

## Safety review

- [ ] No unrelated changes
- [ ] No secrets, credentials, or production data
- [ ] No unintended accounting or inventory behavior changes
- [ ] No unintended POS behavior changes
- [ ] SQLite/MySQL behavior considered where relevant
- [ ] Authorization, validation, and audit behavior preserved
- [ ] Arabic and English UI checked where relevant

## Verification

- [ ] `npm run lint`
- [ ] `npx tsx --test tests/accounting-audit.test.ts`
- [ ] `npm run build`
- [ ] Additional targeted tests (list below)

## Test results and notes

Describe commands actually run, results, and any checks not run.

## Screenshots / evidence (for UI changes)

Add before/after screenshots or a short description of the verification performed.
