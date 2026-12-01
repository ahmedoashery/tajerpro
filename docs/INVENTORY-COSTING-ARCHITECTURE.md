# Inventory Costing and Historical Item Profit Architecture

Status: Approved architecture; implementation pending
Target branch: agent/google-ai-studio

## 1. Non-negotiable accounting invariant

Every posted sale line must store an immutable, fully determined cost at sale posting time. Later purchases, product master costs, valuation settings, and stock adjustments must never change that line's historical cost or profit.

A sale must not be posted with an unknown, zero-by-default, or guessed cost. If the system cannot establish sufficient quantity and a valid cost basis, posting is blocked with an actionable explanation. This rule takes precedence over the general allow-negative-stock preference because negative stock cannot have a reliably known historical cost without a separately approved provisional-cost and revaluation policy.

For each sale line:
- record quantity at the system's defined precision;
- calculate COGS using the activity's configured valuation method;
- calculate net revenue after allocated discounts;
- calculate line profit as net revenue minus historical COGS;
- persist both cost allocations and physical issue allocations for auditability.

## 2. Two independent policies

Persist two independent settings per commercial activity.

### Physical issue policy
- FEFO: earliest valid expiry first; batches without expiry follow dated batches.
- FIFO: oldest received stock first.
- MANUAL: explicitly selected batches, validating available quantities and expiry rules.

Default behavior:
- expiry-controlled or batch-tracked items: FEFO;
- ordinary non-expiry items: FIFO;
- manual selection is an operational override and never changes the accounting valuation method.

### Accounting valuation method
- FIFO: consume oldest available cost layers.
- MOVING_AVERAGE: maintain a weighted average cost and calculate issue cost using the average immediately before each posted movement.

The physical batch picked and the accounting cost layer consumed are related by auditable allocations, but are not assumed to be the same thing. FEFO picking must not silently redefine FIFO accounting valuation.

## 3. Inventory records and cost layers

Keep product_batches as the operational lot/expiry record. It tracks physical quantities and lot identity.

Introduce cost-layer records for valuation:
- activity and product identifiers;
- source type and source document/line;
- receipt timestamp and stable sequence;
- original quantity, remaining quantity, unit cost, remaining value;
- optional physical batch reference;
- status and audit metadata.

Every quantity increase that affects sellable inventory must create a corresponding cost basis:
- purchase receipt;
- opening inventory;
- approved positive stock adjustment;
- customer return, using the original sale's historical cost where applicable;
- transfer-in, using the transfer's carrying cost.

Every quantity decrease must consume cost basis:
- sale;
- purchase return;
- approved negative adjustment;
- transfer-out;
- spoilage, expiry, or write-off.

No inventory movement may change product stock quantity without a corresponding cost-ledger operation in the same database transaction.

## 4. Persisted sale allocations

For each posted sale line, persist:
1. physical issue allocations: exact batch(es) and quantity picked, when batch tracking applies;
2. valuation allocations: cost layer(s), quantity, and unit cost consumed under FIFO, or a snapshot of the moving average used;
3. immutable aggregate historical cost on the invoice line.

The sale, stock movement, physical batch decrements, cost-layer decrements, invoice line cost snapshot, and invoice totals must commit or roll back atomically.

## 5. Moving weighted average

For each product, maintain a cost-basis quantity and value. On receipt:
- new value = previous value + received quantity multiplied by receipt unit cost;
- new quantity = previous quantity + received quantity;
- new average = new value divided by new quantity.

On issue:
- issue cost = issued quantity multiplied by current average immediately before the issue;
- reduce quantity and value by the issued quantity and issue cost;
- persist the exact average and extended cost used on the sale line.

Returns of sales restore the original sale COGS to inventory value, not the current average. Purchase returns reverse the source receipt's remaining layer/value; quantities already sold cannot be returned as available stock.

Rounding must be deterministic and documented. Keep sufficient precision in internal layer/value calculations and round monetary totals at defined document/report boundaries; assign reconciliation residuals deterministically.

## 6. FIFO valuation

Each purchase receipt creates a cost layer. Issues consume layers in receipt sequence, splitting a sale line across layers as required. Each allocation stores layer ID, quantity, and unit cost. Remaining layer quantity/value must never become negative.

A purchase return references its source purchase line/layer and may only remove the unconsumed remainder. If a return is allowed after part of the layer has been sold, the operation must follow an explicit supplier-return cost/stock rule and cannot silently rewrite prior sale COGS.

## 7. Batch and expiry rules

Batch tracking is mandatory for products explicitly marked as expiry-controlled or batch-tracked. For ordinary products, physical batch tracking may be omitted, but cost layers remain mandatory.

For expiry-controlled items:
- receipt requires batch identity and expiry date (or an explicitly approved non-expiring batch classification);
- FEFO selects valid dated batches first;
- expired batches are blocked from sale unless an authorized, audited override is introduced;
- the system verifies that physical batch quantities cover the issue quantity.

For non-batch items, physical stock movements still consume the configured issue order where applicable, while accounting valuation consumes the activity's configured cost basis.

## 8. Opening balances and legacy migration

Never rebuild or rewrite historical posted invoice costs as part of this feature.

Migration is additive and idempotent:
1. Add activity valuation and default issue policy fields with conservative legacy defaults.
2. Backfill legacy physical batches without changing their quantities.
3. Compare each product's stock quantity with the sum of its existing batch quantities.
4. Create an opening/reconciliation cost layer only for a positive unbatched stock remainder, using the verified legacy product cost and marking its provenance as a legacy estimate/opening basis.
5. If batch quantity exceeds product stock, or cost/quantity data is invalid, flag the product for reconciliation and prevent new cost-controlled issues until resolved.
6. For products with no batches, create one legacy opening layer for positive stock at the current stored cost, explicitly flagged as an opening valuation basis rather than a verified historical purchase cost.
7. Preserve all existing invoice line and invoice total snapshots.

The first-run migration must not create duplicate stock or layers if interrupted and retried. Schema changes, backfill markers, and data changes must be transactionally safe where supported.

For a new business, setup must collect the valuation method and default issue policy before normal transactions begin. Opening stock must receive a documented cost basis before it becomes sellable.

## 9. Stock adjustments and transfers

Positive adjustments require a unit cost source: documented cost, an authorized valuation basis, or an explicit opening/reconciliation cost. Negative adjustments consume cost layers using the configured valuation method and record the cost of the write-off.

Transfers must carry the source warehouse's carrying value into the destination. A transfer must not create or destroy total inventory value. If multi-warehouse valuation is not represented by the current schema, implementation must not pretend it is; warehouse-level costing requires an explicit extension of the cost-layer key.

## 10. Returns and invoice edits

Customer returns restore the original invoice-line COGS and, where traceability exists, the original physical batch allocations. Partial returns must proportionally and deterministically reverse the original allocations without exceeding the unreturned quantity.

Invoice edits must reverse the exact prior physical and valuation allocations, then post the replacement sale in one transaction. They must not restore returned or already-reversed quantities twice.

Purchase returns must reference original purchase receipts/layers. They cannot create a negative remaining layer or alter historical sale line costs.

## 11. Settings immutability

Valuation method and activity issue defaults are selected during initial activity setup. After the first posted stock movement or sale, they are locked.

A later change requires a dedicated, owner-authorized conversion workflow:
- backup and reconciliation preview;
- effective date and conversion method;
- inventory quantity/value reconciliation before and after;
- journal/adjustment records where needed;
- explicit confirmation;
- immutable audit record.

A simple settings update must never change the method retroactively.

## 12. Reporting invariants

- Item profit reports use persisted historical sale-line COGS, net of customer returns.
- P&L COGS uses the same posted valuation movements.
- Inventory valuation equals the sum of remaining cost-layer values, reconciled to the stock ledger.
- Product stock quantity equals the sum of tracked physical batch quantities plus non-batch stock, according to the product's tracking mode.
- Reports surface unresolved reconciliation exceptions instead of silently substituting current product cost.
- Historical invoices remain unchanged after later purchases and configuration changes.

## 13. Required test matrix

1. Two receipts at different costs followed by one sale under FIFO.
2. Two receipts at different costs followed by one sale under moving average.
3. FEFO physical issue while accounting valuation remains FIFO.
4. FIFO physical issue while accounting valuation remains moving average.
5. A sale split across multiple physical batches and multiple cost layers.
6. Expiry-controlled sale with missing batch, insufficient batch quantity, or expired batch.
7. Ordinary non-batch item receipt and sale with complete cost layers.
8. Sale blocked when quantity exists but cost basis is missing or insufficient.
9. Negative-stock preference cannot bypass missing cost basis.
10. Partial and full customer returns restore original costs and original batch allocations.
11. Purchase return after partial consumption cannot remove already-sold quantity.
12. Invoice edit reverses and reposts allocations exactly once.
13. Positive and negative stock adjustments preserve quantity/value reconciliation.
14. Migration with no batches, partial batches, mismatched batch totals, and repeated execution.
15. Existing historical invoice costs and profit reports remain unchanged after migration.
16. FIFO layer balances never become negative; moving-average quantity/value never become invalid.
17. P&L COGS equals item-level historical COGS for the same reporting scope.
18. Transaction rollback leaves invoice, stock, batch, and cost-ledger state unchanged.

## 14. Implementation sequence

Phase 1: schema, types, activity settings, migration diagnostics, and opening-cost backfill.
Phase 2: isolated inventory costing service with FIFO and moving-average unit tests.
Phase 3: atomic integration with purchase receipts, sales, physical batch issues, and stock movements.
Phase 4: purchase/customer returns, invoice edits, adjustments, and transfers.
Phase 5: setup/settings UI and locked conversion workflow.
Phase 6: historical profit, inventory valuation, and P&L reconciliation.
Phase 7: full regression suite and documented migration/release procedure.

No phase may silently fall back to products.current_cost_price for a posted sale when a valid cost layer is required.
