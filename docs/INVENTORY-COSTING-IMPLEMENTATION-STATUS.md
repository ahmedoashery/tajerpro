# Inventory Costing Implementation Status

Target branch: agent/google-ai-studio
Architecture: docs/INVENTORY-COSTING-ARCHITECTURE.md
Status: Core posting integration in progress; not production-ready.

## Implemented in this development increment

- Added activity valuation policies and persistent inventory cost layers, cost transactions, sale allocations, batch issue allocations, and migration issue records.
- Added idempotent legacy opening-layer backfill. Existing invoice line and invoice totals are not rewritten.
- Added FIFO and moving weighted-average valuation services.
- Purchase receipts create cost layers for every received line, including non-batch items.
- Purchase edits reverse an unconsumed source layer and create replacement layers. If a source layer was consumed, editing is blocked and the user must use a return or an approved adjustment.
- Supplier returns consume the original purchase-line layer when available; legacy receipts without a source layer use the configured valuation pool.
- Supplier returns against source-linked physical batches now fail atomically if the exact source batch cannot cover the full return; other batches are never substituted.
- Sales consume valuation layers and snapshot exact extended COGS on invoice lines.
- Physical FEFO/FIFO batch issues are recorded separately from accounting cost-layer allocations.
- Expired batches are excluded from issue selection; a sale is blocked if tracked batch quantities cannot cover the requested quantity.
- Full returns, partial returns, and sale invoice edits restore/reverse the original cost allocations; exact batch allocations are restored when present.
- Positive/negative stock adjustments, stocktake differences, and Excel stock changes update the cost ledger in the same transaction as their stock quantity changes.
- Added tests for FIFO, moving average, insufficient cost basis, policy locking, FIFO restoration, and stock-out valuation.
- Added an integration regression case proving that a supplier return cannot silently deduct a different purchase batch when physical FEFO issue and accounting FIFO valuation diverge.

## Important safeguards

- A sale or stock-out cannot consume more quantity than the documented cost-layer balance.
- A tracked batch issue cannot consume expired stock or exceed valid batch availability.
- Activity valuation settings lock after the first valuation movement.
- Product records referenced by cost history cannot be deleted.
- Historical posted invoice costs are not recalculated from the current product cost.

## Not complete yet

1. Setup/settings UI for selecting FIFO or moving weighted average and the physical issue default.
2. Explicit per-product batch/expiry tracking configuration and a manual batch-selection UI. Until that exists, MANUAL issue policy is rejected for products that have batch records.
3. Inventory valuation report and reconciliation dashboard (product stock vs batches vs cost layers vs P&L COGS).
4. Transfer-out/transfer-in valuation integration.
5. Full reconciliation workflow for legacy migration issues and opening balances with missing or mismatched costs.
6. Additional accounting review of supplier-return valuation and purchase-price/refund differences.
7. Complete audit of every remaining stock mutation path and regression coverage for all invoice/purchase edge cases.

## Validation

The source changes and test cases have been committed to the development branch. The TypeScript compiler, test suite, production build, and browser workflows have not been run in this environment. Do not treat this branch as ready for live financial posting until those checks pass and the remaining items above are completed.
