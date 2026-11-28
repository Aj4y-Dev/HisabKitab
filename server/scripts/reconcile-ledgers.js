/**
 * Phase 5 data-reconciliation script (audit remediation).
 *
 * READ-ONLY. Issues no INSERT/UPDATE/DELETE — only SELECTs. Run with:
 *   node scripts/reconcile-ledgers.js
 * from the Server/ directory (needs DATABASE_URL in .env, same as the app).
 *
 * Reports, without changing anything:
 *   1. product.current_stock vs. what the stock_transactions ledger implies
 *   2. customer outstanding/totalCredit/totalPayments vs. what khata_entries implies
 *   3. subscriptions with more than one row for the same account_id
 *   4. purchases that are ORDERED or CANCELLED but have a stock_transactions
 *      row referencing them anyway (best-effort match: StockTransaction has
 *      no purchase_id column, so this matches on the free-text `reason`
 *      field, e.g. "Purchase <uuid> received" — a real purchase_id column
 *      on stock_transactions would make this robust; flagged as a
 *      follow-up, not added here since it's another schema change)
 *   5. cancelled invoices whose line-item stock was never returned (same
 *      reason-text matching limitation as #4)
 *
 * Phase 5 also calls for a second pass, after approval, that WRITES
 * ADJUSTMENT ledger entries to fix any mismatches found. That pass is
 * deliberately not in this file — this script only reports.
 */

const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

function loadDatabaseUrl() {
  const envPath = path.join(__dirname, '..', '.env');
  const envText = fs.readFileSync(envPath, 'utf8');
  const match = envText.match(/^DATABASE_URL=(.*)$/m);
  if (!match) {
    throw new Error('DATABASE_URL not found in .env');
  }
  return match[1].trim().replace(/^['"]|['"]$/g, '');
}

async function tableExists(client, tableName) {
  const r = await client.query(
    `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = $1`,
    [tableName],
  );
  return r.rowCount > 0;
}

async function columnExists(client, tableName, columnName) {
  const r = await client.query(
    `SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
    [tableName, columnName],
  );
  return r.rowCount > 0;
}

async function reconcileProductStock(client) {
  console.log('\n=== 1. Product current_stock vs. stock_transactions ledger ===');

  const products = await client.query(
    `SELECT id, business_id, name, current_stock FROM products`,
  );

  const mismatches = [];
  for (const product of products.rows) {
    const ledger = await client.query(
      `SELECT type, quantity, prev_stock, new_stock, created_at
       FROM stock_transactions
       WHERE product_id = $1
       ORDER BY created_at ASC`,
      [product.id],
    );

    // Expected current stock = the new_stock of the most recent ledger
    // row (each row already records a running balance), or 0 if no
    // ledger rows exist at all.
    const expected =
      ledger.rows.length > 0
        ? Number(ledger.rows[ledger.rows.length - 1].new_stock)
        : 0;
    const actual = Number(product.current_stock);

    if (expected !== actual) {
      mismatches.push({
        productId: product.id,
        name: product.name,
        businessId: product.business_id,
        storedCurrentStock: actual,
        ledgerImpliedStock: expected,
        ledgerRowCount: ledger.rows.length,
      });
    }
  }

  console.log(`Checked ${products.rows.length} products.`);
  if (mismatches.length === 0) {
    console.log('No mismatches found.');
  } else {
    console.log(`${mismatches.length} mismatch(es):`);
    console.table(mismatches);
  }
  return mismatches;
}

async function reconcileCustomerBalances(client) {
  console.log('\n=== 2. Customer outstanding vs. khata_entries ledger ===');

  if (!(await tableExists(client, 'customers'))) {
    console.log('customers table not found — skipping.');
    return [];
  }

  const customers = await client.query(
    `SELECT id, business_id, name, outstanding FROM customers`,
  );

  const mismatches = [];
  for (const customer of customers.rows) {
    const ledger = await client.query(
      `SELECT balance_after FROM khata_entries
       WHERE customer_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [customer.id],
    );

    const expected = ledger.rows.length > 0 ? Number(ledger.rows[0].balance_after) : 0;
    const actual = Number(customer.outstanding);

    if (expected !== actual) {
      mismatches.push({
        customerId: customer.id,
        name: customer.name,
        businessId: customer.business_id,
        storedOutstanding: actual,
        ledgerImpliedOutstanding: expected,
      });
    }
  }

  console.log(`Checked ${customers.rows.length} customers.`);
  if (mismatches.length === 0) {
    console.log('No mismatches found.');
  } else {
    console.log(`${mismatches.length} mismatch(es):`);
    console.table(mismatches);
  }
  return mismatches;
}

async function reportDuplicateSubscriptions(client) {
  console.log('\n=== 3. Subscriptions with duplicate account_id ===');

  // Subscription entity has no explicit column `name` override, so
  // TypeORM uses the camelCase property name as the actual column name
  // (unlike most other entities here, which set snake_case explicitly).
  const r = await client.query(
    `SELECT "accountId", COUNT(*) AS row_count, array_agg(id ORDER BY "createdAt") AS subscription_ids
     FROM subscriptions
     GROUP BY "accountId"
     HAVING COUNT(*) > 1`,
  );

  console.log(`${r.rows.length} account(s) with more than one subscription row.`);
  if (r.rows.length > 0) {
    console.table(r.rows);
  }
  return r.rows;
}

async function reportPurchasesWithPrematureStock(client) {
  console.log(
    '\n=== 4. ORDERED/CANCELLED purchases with a matching stock_transactions row ===',
  );
  console.log(
    '(best-effort: matches on reason text, since stock_transactions has no purchase_id column)',
  );

  const purchases = await client.query(
    `SELECT id, business_id, status FROM purchases WHERE status IN ('ORDERED', 'CANCELLED')`,
  );

  const flagged = [];
  for (const purchase of purchases.rows) {
    const r = await client.query(
      `SELECT id, type, reason, created_at FROM stock_transactions
       WHERE reason ILIKE $1`,
      [`%Purchase ${purchase.id}%`],
    );
    if (r.rows.length > 0) {
      flagged.push({
        purchaseId: purchase.id,
        purchaseStatus: purchase.status,
        matchingStockTxnCount: r.rows.length,
      });
    }
  }

  console.log(`Checked ${purchases.rows.length} ORDERED/CANCELLED purchases.`);
  if (flagged.length === 0) {
    console.log('None found.');
  } else {
    console.table(flagged);
  }
  return flagged;
}

async function reportCancelledInvoicesMissingReturns(client) {
  console.log(
    '\n=== 5. Cancelled invoices whose stock was never returned ===',
  );
  console.log(
    '(best-effort: matches on reason text, since stock_transactions has no invoice_id column)',
  );

  const invoices = await client.query(
    `SELECT id, invoice_number, business_id FROM invoices WHERE status = 'CANCELLED'`,
  );

  const flagged = [];
  for (const invoice of invoices.rows) {
    const itemCount = await client.query(
      `SELECT COUNT(*) FROM invoice_items WHERE invoice_id = $1`,
      [invoice.id],
    );
    const returns = await client.query(
      `SELECT COUNT(*) FROM stock_transactions
       WHERE type = 'RETURN' AND reason ILIKE $1`,
      [`%Invoice ${invoice.invoice_number}%`],
    );

    const expectedReturns = Number(itemCount.rows[0].count);
    const actualReturns = Number(returns.rows[0].count);

    if (expectedReturns > 0 && actualReturns < expectedReturns) {
      flagged.push({
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoice_number,
        businessId: invoice.business_id,
        lineItemCount: expectedReturns,
        matchingReturnTxnCount: actualReturns,
      });
    }
  }

  console.log(`Checked ${invoices.rows.length} cancelled invoices.`);
  if (flagged.length === 0) {
    console.log('None found.');
  } else {
    console.table(flagged);
  }
  return flagged;
}

async function main() {
  const url = loadDatabaseUrl();
  const client = new Client({ connectionString: url });
  await client.connect();

  console.log('Connected. Running READ-ONLY reconciliation — no writes.');

  const hasAmountPaid = await columnExists(client, 'purchases', 'amount_paid');
  const hasSupplierTxns = await tableExists(client, 'supplier_transactions');
  if (!hasAmountPaid || !hasSupplierTxns) {
    console.log(
      '\nNOTE: purchases.amount_paid and/or supplier_transactions are missing from this ' +
        'database — the app has not been restarted/synced since the Phase 3/4 schema ' +
        'additions were made. Restart the app (synchronize: true) before relying on those ' +
        'features; this script runs fine without them since it only checks product stock, ' +
        'customer balances, subscriptions, and purchase/invoice stock-movement consistency.',
    );
  }

  const results = {
    productStockMismatches: await reconcileProductStock(client),
    customerBalanceMismatches: await reconcileCustomerBalances(client),
    duplicateSubscriptions: await reportDuplicateSubscriptions(client),
    purchasesWithPrematureStock: await reportPurchasesWithPrematureStock(client),
    cancelledInvoicesMissingReturns:
      await reportCancelledInvoicesMissingReturns(client),
  };

  console.log('\n=== Summary ===');
  console.log(
    JSON.stringify(
      {
        productStockMismatches: results.productStockMismatches.length,
        customerBalanceMismatches: results.customerBalanceMismatches.length,
        duplicateSubscriptions: results.duplicateSubscriptions.length,
        purchasesWithPrematureStock: results.purchasesWithPrematureStock.length,
        cancelledInvoicesMissingReturns:
          results.cancelledInvoicesMissingReturns.length,
      },
      null,
      2,
    ),
  );

  await client.end();
}

main().catch((err) => {
  console.error('Reconciliation script failed:', err);
  process.exit(1);
});
