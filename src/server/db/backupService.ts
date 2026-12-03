import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import {
  computeInvoiceChainHash,
  getMachineFingerprint,
} from '../security/licenseEngine.ts';

export const BACKUP_APP_ID = 'tajirpro';
export const BACKUP_FORMAT_VERSION = '2.0';
export const BACKUP_SCHEMA_VERSION = 1;
export const BACKUP_ENC_AAD = 'tajirpro:backup-enc:2.0';
export const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

export const BACKUP_UNENCRYPTED_SECURITY_WARNING =
  'تحذير أمني: هذه النسخة الاحتياطية غير مشفرة وتحتوي على كافة بيانات المنشأة وسجلاتها المالية وبصمات رموز الدخول (PIN hashes). احفظ الملف في مكان آمن ولا تشاركه.';

export const BACKUP_TABLE_NAMES = [
  'store_settings',
  'activity_inventory_policies',
  'staff_users',
  'treasuries',
  'suppliers',
  'customers',
  'equity_partners',
  'document_templates',
  'custom_report_presets',
  'scheduled_report_configs',
  'shift_closures',
  'products',
  'store_promotions',
  'store_expenses',
  'recurring_expenses',
  'scheduled_report_digests',
  'invoices',
  'purchase_orders',
  'product_price_history',
  'stock_movements',
  'inventory_cost_transactions',
  'inventory_cost_migration_issues',
  'equity_drawings',
  'invoice_items',
  'invoice_payment_allocations',
  'purchase_items',
  'product_batches',
  'inventory_cost_layers',
  'inventory_cost_allocations',
  'inventory_batch_issue_allocations',
  'sales_quotations',
  'invoice_returns',
  'invoice_return_items',
  'purchase_returns',
  'purchase_return_items',
  'payment_transactions',
  'security_audit_logs',
] as const;

export type BackupTableName = (typeof BACKUP_TABLE_NAMES)[number];

const REVERSE_DELETE_ORDER: readonly BackupTableName[] = [
  'inventory_cost_allocations',
  'inventory_batch_issue_allocations',
  'inventory_cost_migration_issues',
  'inventory_cost_layers',
  'inventory_cost_transactions',
  'activity_inventory_policies',
  'invoice_return_items',
  'invoice_returns',
  'purchase_return_items',
  'purchase_returns',
  'payment_transactions',
  'sales_quotations',
  'product_batches',
  'purchase_items',
  'invoice_payment_allocations',
  'invoice_items',
  'equity_drawings',
  'stock_movements',
  'product_price_history',
  'purchase_orders',
  'invoices',
  'scheduled_report_digests',
  'recurring_expenses',
  'store_expenses',
  'store_promotions',
  'products',
  'shift_closures',
  'scheduled_report_configs',
  'custom_report_presets',
  'document_templates',
  'equity_partners',
  'customers',
  'suppliers',
  'treasuries',
  'staff_users',
  'security_audit_logs',
  'store_settings',
];

type ColumnKind = 'string' | 'number' | 'integer' | 'boolean_int' | 'nullable_string' | 'nullable_number';

interface ColumnSpec {
  name: string;
  kind: ColumnKind;
  defaultVal?: string | number | null;
}

interface RelationshipSpec {
  column: string;
  targetTable: BackupTableName | 'customers|suppliers' | 'staff_users|system';
  classification: 'mandatory' | 'optional' | 'historical' | 'polymorphic';
  nullable: boolean;
}

interface TableSpec {
  name: BackupTableName;
  primaryKey?: string;
  orderBy: string;
  columns: readonly ColumnSpec[];
  excludedExportColumns?: readonly string[];
  uniqueColumns?: readonly string[];
  relationships?: readonly RelationshipSpec[];
}

const TABLE_SPECS: Record<BackupTableName, TableSpec> = {
  store_settings: {
    name: 'store_settings',
    orderBy: 'id ASC',
    excludedExportColumns: ['auth_secret', 'license_key', 'mysql_config_json'],
    columns: [
      { name: 'id', kind: 'integer' },
      { name: 'store_name', kind: 'string' },
      { name: 'activity_id', kind: 'string' },
      { name: 'phone', kind: 'string' },
      { name: 'address', kind: 'string' },
      { name: 'tax_number', kind: 'string', defaultVal: '' },
      { name: 'receipt_footer', kind: 'string' },
      { name: 'payment_config_json', kind: 'string', defaultVal: '{}' },
      { name: 'role_permissions_json', kind: 'string', defaultVal: '{}' },
      { name: 'vat_percent', kind: 'number', defaultVal: 0 },
      { name: 'allow_negative_stock', kind: 'boolean_int', defaultVal: 0 },
      { name: 'allow_duplicate_invoice_items', kind: 'boolean_int', defaultVal: 0 },
      { name: 'auto_print_after_sale', kind: 'boolean_int', defaultVal: 0 },
      { name: 'require_login_on_start', kind: 'boolean_int', defaultVal: 1 },
      { name: 'print_template_json', kind: 'string', defaultVal: '{}' },
      { name: 'loyalty_config_json', kind: 'string', defaultVal: '{}' },
      { name: 'skip_demo_seed', kind: 'boolean_int', defaultVal: 1 },
      { name: 'setup_completed', kind: 'boolean_int', defaultVal: 1 },
      { name: 'custom_activities_json', kind: 'string', defaultVal: '[]' },
    ],
  },
  activity_inventory_policies: {
    name: 'activity_inventory_policies',
    primaryKey: 'activity_id',
    orderBy: 'activity_id ASC',
    columns: [
      { name: 'activity_id', kind: 'string' },
      { name: 'valuation_method', kind: 'string', defaultVal: 'FIFO' },
      { name: 'default_issue_policy', kind: 'string', defaultVal: 'FEFO' },
      { name: 'locked_at', kind: 'nullable_string', defaultVal: null },
      { name: 'policy_version', kind: 'integer', defaultVal: 1 },
      { name: 'created_at', kind: 'string' },
      { name: 'updated_at', kind: 'string' },
    ],
  },
  staff_users: {
    name: 'staff_users',
    orderBy: 'id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'name', kind: 'string' },
      { name: 'role', kind: 'string' },
      { name: 'pin_hash', kind: 'string' },
      { name: 'active', kind: 'boolean_int', defaultVal: 1 },
      { name: 'last_login_at', kind: 'nullable_string', defaultVal: null },
      { name: 'token_version', kind: 'integer', defaultVal: 1 },
      { name: 'custom_permissions_json', kind: 'string', defaultVal: '{}' },
    ],
  },
  treasuries: {
    name: 'treasuries',
    orderBy: 'id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'name', kind: 'string' },
      { name: 'type', kind: 'string' },
      { name: 'account_number', kind: 'string', defaultVal: '' },
      { name: 'current_balance', kind: 'number', defaultVal: 0 },
      { name: 'active', kind: 'boolean_int', defaultVal: 1 },
      { name: 'is_default', kind: 'boolean_int', defaultVal: 0 },
      { name: 'notes', kind: 'string', defaultVal: '' },
      { name: 'updated_at', kind: 'string' },
    ],
  },
  suppliers: {
    name: 'suppliers',
    orderBy: 'id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'name', kind: 'string' },
      { name: 'phone', kind: 'string' },
      { name: 'category', kind: 'string' },
      { name: 'balance_due', kind: 'number', defaultVal: 0 },
      { name: 'last_supply_at', kind: 'nullable_string', defaultVal: null },
      { name: 'notes', kind: 'string', defaultVal: '' },
      { name: 'opening_balance', kind: 'number', defaultVal: 0 },
    ],
  },
  customers: {
    name: 'customers',
    orderBy: 'id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'name', kind: 'string' },
      { name: 'phone', kind: 'string' },
      { name: 'balance_due', kind: 'number', defaultVal: 0 },
      { name: 'total_purchases', kind: 'number', defaultVal: 0 },
      { name: 'last_purchase_at', kind: 'nullable_string', defaultVal: null },
      { name: 'credit_limit', kind: 'number', defaultVal: 5000 },
      { name: 'notes', kind: 'string', defaultVal: '' },
      { name: 'loyalty_points', kind: 'number', defaultVal: 0 },
      { name: 'store_credit_balance', kind: 'number', defaultVal: 0 },
      { name: 'default_price_tier', kind: 'string', defaultVal: 'retail' },
      { name: 'default_discount_percent', kind: 'number', defaultVal: 0 },
      { name: 'opening_balance', kind: 'number', defaultVal: 0 },
    ],
  },
  equity_partners: {
    name: 'equity_partners',
    orderBy: 'id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'name', kind: 'string' },
      { name: 'phone', kind: 'string', defaultVal: '' },
      { name: 'role_title', kind: 'string', defaultVal: 'شريك' },
      { name: 'capital_contribution', kind: 'number', defaultVal: 0 },
      { name: 'profit_share_percent', kind: 'number', defaultVal: 0 },
      { name: 'active', kind: 'boolean_int', defaultVal: 1 },
      { name: 'notes', kind: 'string', defaultVal: '' },
      { name: 'created_at', kind: 'string' },
      { name: 'updated_at', kind: 'string' },
    ],
  },
  document_templates: {
    name: 'document_templates',
    orderBy: 'id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'kind', kind: 'string' },
      { name: 'name_ar', kind: 'string' },
      { name: 'paper_size', kind: 'string', defaultVal: 'a4' },
      { name: 'style', kind: 'string', defaultVal: 'modern_emerald' },
      { name: 'accent_color', kind: 'string', defaultVal: '#059669' },
      { name: 'header_title', kind: 'string', defaultVal: '' },
      { name: 'header_subtitle', kind: 'string', defaultVal: '' },
      { name: 'footer_note', kind: 'string', defaultVal: '' },
      { name: 'show_logo', kind: 'boolean_int', defaultVal: 1 },
      { name: 'show_tax_number', kind: 'boolean_int', defaultVal: 1 },
      { name: 'show_barcode', kind: 'boolean_int', defaultVal: 1 },
      { name: 'show_split_payments', kind: 'boolean_int', defaultVal: 1 },
      { name: 'show_signature_line', kind: 'boolean_int', defaultVal: 1 },
      { name: 'columns_json', kind: 'string', defaultVal: '[]' },
      { name: 'sample_rows_json', kind: 'string', defaultVal: '[]' },
      { name: 'preview_png_data_url', kind: 'string', defaultVal: '' },
      { name: 'xlsx_file_name', kind: 'string' },
      { name: 'png_file_name', kind: 'string' },
      { name: 'updated_at', kind: 'string' },
    ],
  },
  custom_report_presets: {
    name: 'custom_report_presets',
    orderBy: 'id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'name', kind: 'string' },
      { name: 'config_json', kind: 'string' },
      { name: 'created_by', kind: 'string', defaultVal: '' },
      { name: 'updated_at', kind: 'string' },
    ],
  },
  scheduled_report_configs: {
    name: 'scheduled_report_configs',
    orderBy: 'id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'name', kind: 'string' },
      { name: 'active', kind: 'boolean_int', defaultVal: 1 },
      { name: 'frequency', kind: 'string', defaultVal: 'daily' },
      { name: 'day_of_week', kind: 'integer', defaultVal: 6 },
      { name: 'send_time', kind: 'string', defaultVal: '21:00' },
      { name: 'channel', kind: 'string', defaultVal: 'in_app' },
      { name: 'recipient_emails_json', kind: 'string', defaultVal: '[]' },
      { name: 'activity_filter', kind: 'string', defaultVal: 'all' },
      { name: 'include_profits', kind: 'boolean_int', defaultVal: 1 },
      { name: 'include_alerts', kind: 'boolean_int', defaultVal: 1 },
      { name: 'last_run_at', kind: 'nullable_string', defaultVal: null },
      { name: 'last_run_period_key', kind: 'nullable_string', defaultVal: null },
      { name: 'created_at', kind: 'string' },
      { name: 'updated_at', kind: 'string' },
    ],
  },
  shift_closures: {
    name: 'shift_closures',
    orderBy: 'closed_at ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'closed_at', kind: 'string' },
      { name: 'period_start_at', kind: 'string' },
      { name: 'cashier_id', kind: 'string' },
      { name: 'cashier_name', kind: 'string' },
      { name: 'opening_float', kind: 'number', defaultVal: 0 },
      { name: 'cash_sales', kind: 'number', defaultVal: 0 },
      { name: 'expected_cash', kind: 'number', defaultVal: 0 },
      { name: 'actual_cash', kind: 'number', defaultVal: 0 },
      { name: 'variance', kind: 'number', defaultVal: 0 },
      { name: 'instapay_total', kind: 'number', defaultVal: 0 },
      { name: 'wallet_total', kind: 'number', defaultVal: 0 },
      { name: 'card_total', kind: 'number', defaultVal: 0 },
      { name: 'credit_total', kind: 'number', defaultVal: 0 },
      { name: 'invoice_count', kind: 'integer', defaultVal: 0 },
      { name: 'returned_count', kind: 'integer', defaultVal: 0 },
      { name: 'notes', kind: 'string', defaultVal: '' },
      { name: 'cash_expenses', kind: 'number', defaultVal: 0 },
      { name: 'cash_collections', kind: 'number', defaultVal: 0 },
      { name: 'cash_returns', kind: 'number', defaultVal: 0 },
      { name: 'cash_supplier_payouts', kind: 'number', defaultVal: 0 },
      { name: 'cash_equity_drawings', kind: 'number', defaultVal: 0 },
    ],
    relationships: [
      { column: 'cashier_id', targetTable: 'staff_users', classification: 'historical', nullable: false },
    ],
  },
  products: {
    name: 'products',
    orderBy: 'id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'sku', kind: 'string' },
      { name: 'barcode', kind: 'string' },
      { name: 'name', kind: 'string' },
      { name: 'category', kind: 'string' },
      { name: 'unit', kind: 'string' },
      { name: 'attribute_value', kind: 'string', defaultVal: '' },
      { name: 'activity_id', kind: 'string' },
      { name: 'current_cost_price', kind: 'number' },
      { name: 'current_sale_price', kind: 'number' },
      { name: 'half_wholesale_price', kind: 'number', defaultVal: 0 },
      { name: 'wholesale_price', kind: 'number', defaultVal: 0 },
      { name: 'stock_qty', kind: 'number', defaultVal: 0 },
      { name: 'min_stock_alert', kind: 'number', defaultVal: 5 },
      { name: 'max_stock_limit', kind: 'number', defaultVal: 60 },
      { name: 'supplier_id', kind: 'nullable_string', defaultVal: null },
      { name: 'inventory_tracking_mode', kind: 'string', defaultVal: 'legacy' },
      { name: 'updated_at', kind: 'string' },
    ],
    relationships: [
      { column: 'supplier_id', targetTable: 'suppliers', classification: 'optional', nullable: true },
    ],
  },
  store_promotions: {
    name: 'store_promotions',
    orderBy: 'id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'name', kind: 'string' },
      { name: 'active', kind: 'boolean_int', defaultVal: 1 },
      { name: 'rule_type', kind: 'string', defaultVal: 'percent' },
      { name: 'value', kind: 'number', defaultVal: 0 },
      { name: 'min_subtotal', kind: 'number', defaultVal: 0 },
      { name: 'min_qty', kind: 'number', defaultVal: 0 },
      { name: 'category', kind: 'string', defaultVal: 'all' },
      { name: 'product_id', kind: 'nullable_string', defaultVal: null },
      { name: 'starts_at', kind: 'nullable_string', defaultVal: null },
      { name: 'ends_at', kind: 'nullable_string', defaultVal: null },
      { name: 'created_at', kind: 'string' },
    ],
    relationships: [
      { column: 'product_id', targetTable: 'products', classification: 'optional', nullable: true },
    ],
  },
  store_expenses: {
    name: 'store_expenses',
    orderBy: 'created_at ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'title', kind: 'string' },
      { name: 'category', kind: 'string' },
      { name: 'amount', kind: 'number' },
      { name: 'payment_source', kind: 'string', defaultVal: 'cash_drawer' },
      { name: 'actor_name', kind: 'string' },
      { name: 'notes', kind: 'string', defaultVal: '' },
      { name: 'created_at', kind: 'string' },
      { name: 'treasury_id', kind: 'nullable_string', defaultVal: null },
      { name: 'treasury_name', kind: 'string', defaultVal: '' },
      { name: 'receipt_ref', kind: 'string', defaultVal: '' },
    ],
    relationships: [
      { column: 'treasury_id', targetTable: 'treasuries', classification: 'historical', nullable: true },
    ],
  },
  recurring_expenses: {
    name: 'recurring_expenses',
    orderBy: 'id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'title', kind: 'string' },
      { name: 'category', kind: 'string' },
      { name: 'amount', kind: 'number' },
      { name: 'payment_source', kind: 'string', defaultVal: 'cash_drawer' },
      { name: 'treasury_id', kind: 'nullable_string', defaultVal: null },
      { name: 'treasury_name', kind: 'string', defaultVal: '' },
      { name: 'frequency', kind: 'string', defaultVal: 'monthly' },
      { name: 'next_due_date', kind: 'string' },
      { name: 'last_paid_at', kind: 'nullable_string', defaultVal: null },
      { name: 'active', kind: 'boolean_int', defaultVal: 1 },
      { name: 'notes', kind: 'string', defaultVal: '' },
      { name: 'created_at', kind: 'string' },
    ],
    relationships: [
      { column: 'treasury_id', targetTable: 'treasuries', classification: 'optional', nullable: true },
    ],
  },
  scheduled_report_digests: {
    name: 'scheduled_report_digests',
    orderBy: 'created_at ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'schedule_id', kind: 'string' },
      { name: 'schedule_name', kind: 'string' },
      { name: 'frequency', kind: 'string' },
      { name: 'period_key', kind: 'string' },
      { name: 'from_date', kind: 'string' },
      { name: 'to_date', kind: 'string' },
      { name: 'title', kind: 'string' },
      { name: 'summary_json', kind: 'string' },
      { name: 'channel', kind: 'string' },
      { name: 'in_app_delivered', kind: 'boolean_int', defaultVal: 1 },
      { name: 'email_status', kind: 'string', defaultVal: 'not_requested' },
      { name: 'email_error', kind: 'string', defaultVal: '' },
      { name: 'recipient_emails_json', kind: 'string', defaultVal: '[]' },
      { name: 'read_by_user_ids_json', kind: 'string', defaultVal: '[]' },
      { name: 'is_manual_run', kind: 'boolean_int', defaultVal: 0 },
      { name: 'created_at', kind: 'string' },
    ],
    relationships: [
      { column: 'schedule_id', targetTable: 'scheduled_report_configs', classification: 'historical', nullable: false },
    ],
  },
  invoices: {
    name: 'invoices',
    orderBy: 'created_at ASC, id ASC',
    uniqueColumns: ['invoice_number'],
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'invoice_number', kind: 'string' },
      { name: 'activity_id', kind: 'string', defaultVal: 'grocery' },
      { name: 'created_at', kind: 'string' },
      { name: 'cashier_name', kind: 'string' },
      { name: 'terminal_name', kind: 'string' },
      { name: 'customer_id', kind: 'nullable_string', defaultVal: null },
      { name: 'customer_name', kind: 'string' },
      { name: 'payment_method', kind: 'string' },
      { name: 'payment_ref', kind: 'string', defaultVal: '' },
      { name: 'subtotal', kind: 'number' },
      { name: 'discount_total', kind: 'number', defaultVal: 0 },
      { name: 'grand_total', kind: 'number' },
      { name: 'total_cost_at_sale', kind: 'number' },
      { name: 'total_profit', kind: 'number' },
      { name: 'paid_amount', kind: 'number' },
      { name: 'change_amount', kind: 'number', defaultVal: 0 },
      { name: 'status', kind: 'string', defaultVal: 'completed' },
      { name: 'notes', kind: 'string', defaultVal: '' },
      { name: 'prev_hash', kind: 'string' },
      { name: 'row_hash', kind: 'string' },
      { name: 'returned_total', kind: 'number', defaultVal: 0 },
      { name: 'due_date', kind: 'nullable_string', defaultVal: null },
      { name: 'loyalty_points_earned', kind: 'number', defaultVal: 0 },
      { name: 'loyalty_points_redeemed', kind: 'number', defaultVal: 0 },
      { name: 'store_credit_used', kind: 'number', defaultVal: 0 },
      { name: 'promotion_discount', kind: 'number', defaultVal: 0 },
      { name: 'exchange_for_invoice_id', kind: 'nullable_string', defaultVal: null },
    ],
    relationships: [
      { column: 'customer_id', targetTable: 'customers', classification: 'optional', nullable: true },
      { column: 'exchange_for_invoice_id', targetTable: 'invoices', classification: 'optional', nullable: true },
    ],
  },
  purchase_orders: {
    name: 'purchase_orders',
    orderBy: 'created_at ASC, id ASC',
    uniqueColumns: ['purchase_number'],
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'purchase_number', kind: 'string' },
      { name: 'supplier_id', kind: 'string' },
      { name: 'supplier_name', kind: 'string' },
      { name: 'activity_id', kind: 'string', defaultVal: 'grocery' },
      { name: 'created_at', kind: 'string' },
      { name: 'actor_name', kind: 'string' },
      { name: 'supplier_invoice_ref', kind: 'string', defaultVal: '' },
      { name: 'grand_total', kind: 'number' },
      { name: 'paid_amount', kind: 'number', defaultVal: 0 },
      { name: 'remaining_debt', kind: 'number', defaultVal: 0 },
      { name: 'payment_source', kind: 'string', defaultVal: 'cash' },
      { name: 'notes', kind: 'string', defaultVal: '' },
      { name: 'treasury_id', kind: 'nullable_string', defaultVal: null },
      { name: 'treasury_name', kind: 'string', defaultVal: '' },
      { name: 'returned_total', kind: 'number', defaultVal: 0 },
    ],
    relationships: [
      { column: 'supplier_id', targetTable: 'suppliers', classification: 'mandatory', nullable: false },
      { column: 'treasury_id', targetTable: 'treasuries', classification: 'historical', nullable: true },
    ],
  },
  product_price_history: {
    name: 'product_price_history',
    orderBy: 'changed_at ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'product_id', kind: 'string' },
      { name: 'product_name', kind: 'string' },
      { name: 'old_cost_price', kind: 'number' },
      { name: 'new_cost_price', kind: 'number' },
      { name: 'old_sale_price', kind: 'number' },
      { name: 'new_sale_price', kind: 'number' },
      { name: 'changed_by', kind: 'string' },
      { name: 'reason', kind: 'string' },
      { name: 'changed_at', kind: 'string' },
    ],
    relationships: [
      { column: 'product_id', targetTable: 'products', classification: 'mandatory', nullable: false },
    ],
  },
  stock_movements: {
    name: 'stock_movements',
    orderBy: 'created_at ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'product_id', kind: 'string' },
      { name: 'product_name', kind: 'string' },
      { name: 'delta_qty', kind: 'number' },
      { name: 'after_qty', kind: 'number' },
      { name: 'reason', kind: 'string' },
      { name: 'terminal_name', kind: 'string' },
      { name: 'actor_name', kind: 'string' },
      { name: 'created_at', kind: 'string' },
    ],
    relationships: [
      { column: 'product_id', targetTable: 'products', classification: 'historical', nullable: false },
    ],
  },
  equity_drawings: {
    name: 'equity_drawings',
    orderBy: 'created_at ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'partner_id', kind: 'string' },
      { name: 'partner_name', kind: 'string' },
      { name: 'amount', kind: 'number' },
      { name: 'treasury_id', kind: 'nullable_string', defaultVal: null },
      { name: 'treasury_name', kind: 'string', defaultVal: '' },
      { name: 'type', kind: 'string', defaultVal: 'draw' },
      { name: 'notes', kind: 'string', defaultVal: '' },
      { name: 'actor_name', kind: 'string' },
      { name: 'created_at', kind: 'string' },
    ],
    relationships: [
      { column: 'partner_id', targetTable: 'equity_partners', classification: 'mandatory', nullable: false },
      { column: 'treasury_id', targetTable: 'treasuries', classification: 'historical', nullable: true },
    ],
  },
  invoice_items: {
    name: 'invoice_items',
    orderBy: 'invoice_id ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'invoice_id', kind: 'string' },
      { name: 'product_id', kind: 'string' },
      { name: 'product_name', kind: 'string' },
      { name: 'activity_id', kind: 'string', defaultVal: 'grocery' },
      { name: 'unit', kind: 'string' },
      { name: 'quantity', kind: 'number' },
      { name: 'unit_cost_at_sale', kind: 'number' },
      { name: 'line_cost_at_sale', kind: 'number', defaultVal: 0 },
      { name: 'unit_sale_price', kind: 'number' },
      { name: 'price_tier', kind: 'string', defaultVal: 'retail' },
      { name: 'discount_amount', kind: 'number', defaultVal: 0 },
      { name: 'line_total', kind: 'number' },
      { name: 'line_profit', kind: 'number' },
      { name: 'returned_quantity', kind: 'number', defaultVal: 0 },
    ],
    relationships: [
      { column: 'invoice_id', targetTable: 'invoices', classification: 'mandatory', nullable: false },
      { column: 'product_id', targetTable: 'products', classification: 'mandatory', nullable: false },
    ],
  },
  invoice_payment_allocations: {
    name: 'invoice_payment_allocations',
    orderBy: 'invoice_id ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'invoice_id', kind: 'string' },
      { name: 'treasury_id', kind: 'nullable_string', defaultVal: null },
      { name: 'treasury_name', kind: 'string' },
      { name: 'method', kind: 'string' },
      { name: 'amount', kind: 'number' },
      { name: 'fee_amount', kind: 'number', defaultVal: 0 },
      { name: 'reference_code', kind: 'string', defaultVal: '' },
    ],
    relationships: [
      { column: 'invoice_id', targetTable: 'invoices', classification: 'mandatory', nullable: false },
      { column: 'treasury_id', targetTable: 'treasuries', classification: 'optional', nullable: true },
    ],
  },
  purchase_items: {
    name: 'purchase_items',
    orderBy: 'purchase_id ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'purchase_id', kind: 'string' },
      { name: 'product_id', kind: 'string' },
      { name: 'product_name', kind: 'string' },
      { name: 'unit', kind: 'string' },
      { name: 'quantity', kind: 'number' },
      { name: 'unit_cost', kind: 'number' },
      { name: 'new_sale_price', kind: 'nullable_number', defaultVal: null },
      { name: 'line_total', kind: 'number' },
      { name: 'batch_id', kind: 'nullable_string', defaultVal: null },
      { name: 'batch_code', kind: 'string', defaultVal: '' },
      { name: 'expiry_date', kind: 'nullable_string', defaultVal: null },
      { name: 'returned_quantity', kind: 'number', defaultVal: 0 },
    ],
    relationships: [
      { column: 'purchase_id', targetTable: 'purchase_orders', classification: 'mandatory', nullable: false },
      { column: 'product_id', targetTable: 'products', classification: 'historical', nullable: false },
    ],
  },
  product_batches: {
    name: 'product_batches',
    orderBy: 'created_at ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'product_id', kind: 'string' },
      { name: 'product_name', kind: 'string' },
      { name: 'batch_code', kind: 'string' },
      { name: 'expiry_date', kind: 'nullable_string', defaultVal: null },
      { name: 'qty', kind: 'number', defaultVal: 0 },
      { name: 'cost_price', kind: 'number', defaultVal: 0 },
      { name: 'supplier_id', kind: 'nullable_string', defaultVal: null },
      { name: 'purchase_id', kind: 'nullable_string', defaultVal: null },
      { name: 'created_at', kind: 'string' },
    ],
    relationships: [
      { column: 'product_id', targetTable: 'products', classification: 'mandatory', nullable: false },
      { column: 'supplier_id', targetTable: 'suppliers', classification: 'optional', nullable: true },
      { column: 'purchase_id', targetTable: 'purchase_orders', classification: 'optional', nullable: true },
    ],
  },
  sales_quotations: {
    name: 'sales_quotations',
    orderBy: 'created_at ASC, id ASC',
    uniqueColumns: ['quotation_number'],
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'quotation_number', kind: 'string' },
      { name: 'activity_id', kind: 'string' },
      { name: 'customer_id', kind: 'nullable_string', defaultVal: null },
      { name: 'customer_name', kind: 'string' },
      { name: 'customer_phone', kind: 'string', defaultVal: '' },
      { name: 'status', kind: 'string', defaultVal: 'active' },
      { name: 'items_json', kind: 'string' },
      { name: 'subtotal', kind: 'number', defaultVal: 0 },
      { name: 'discount_total', kind: 'number', defaultVal: 0 },
      { name: 'grand_total', kind: 'number', defaultVal: 0 },
      { name: 'valid_until', kind: 'string' },
      { name: 'notes', kind: 'string', defaultVal: '' },
      { name: 'created_by', kind: 'string', defaultVal: '' },
      { name: 'converted_invoice_id', kind: 'nullable_string', defaultVal: null },
      { name: 'created_at', kind: 'string' },
      { name: 'updated_at', kind: 'string' },
    ],
    relationships: [
      { column: 'customer_id', targetTable: 'customers', classification: 'historical', nullable: true },
      { column: 'converted_invoice_id', targetTable: 'invoices', classification: 'historical', nullable: true },
    ],
  },
  invoice_returns: {
    name: 'invoice_returns',
    orderBy: 'created_at ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'invoice_id', kind: 'string' },
      { name: 'created_at', kind: 'string' },
      { name: 'actor_name', kind: 'string' },
      { name: 'reason', kind: 'string', defaultVal: '' },
      { name: 'return_total', kind: 'number', defaultVal: 0 },
      { name: 'cash_refunded', kind: 'number', defaultVal: 0 },
      { name: 'credit_debt_reduced', kind: 'number', defaultVal: 0 },
      { name: 'store_credit_added', kind: 'number', defaultVal: 0 },
      { name: 'treasury_id', kind: 'nullable_string', defaultVal: null },
      { name: 'treasury_name', kind: 'string', defaultVal: '' },
      { name: 'exchange_invoice_id', kind: 'nullable_string', defaultVal: null },
      { name: 'exchange_invoice_number', kind: 'nullable_string', defaultVal: null },
    ],
    relationships: [
      { column: 'invoice_id', targetTable: 'invoices', classification: 'mandatory', nullable: false },
      { column: 'treasury_id', targetTable: 'treasuries', classification: 'historical', nullable: true },
      { column: 'exchange_invoice_id', targetTable: 'invoices', classification: 'optional', nullable: true },
    ],
  },
  invoice_return_items: {
    name: 'invoice_return_items',
    orderBy: 'return_id ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'return_id', kind: 'string' },
      { name: 'invoice_item_id', kind: 'string' },
      { name: 'product_id', kind: 'string' },
      { name: 'product_name', kind: 'string' },
      { name: 'quantity', kind: 'number' },
      { name: 'refund_amount', kind: 'number' },
      { name: 'cost_recovered', kind: 'number' },
    ],
    relationships: [
      { column: 'return_id', targetTable: 'invoice_returns', classification: 'mandatory', nullable: false },
      { column: 'invoice_item_id', targetTable: 'invoice_items', classification: 'mandatory', nullable: false },
      { column: 'product_id', targetTable: 'products', classification: 'historical', nullable: false },
    ],
  },
  purchase_returns: {
    name: 'purchase_returns',
    orderBy: 'created_at ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'purchase_id', kind: 'string' },
      { name: 'created_at', kind: 'string' },
      { name: 'actor_name', kind: 'string' },
      { name: 'reason', kind: 'string', defaultVal: '' },
      { name: 'return_total', kind: 'number', defaultVal: 0 },
      { name: 'debt_reduced', kind: 'number', defaultVal: 0 },
      { name: 'cash_refunded', kind: 'number', defaultVal: 0 },
      { name: 'treasury_id', kind: 'nullable_string', defaultVal: null },
      { name: 'treasury_name', kind: 'string', defaultVal: '' },
    ],
    relationships: [
      { column: 'purchase_id', targetTable: 'purchase_orders', classification: 'mandatory', nullable: false },
      { column: 'treasury_id', targetTable: 'treasuries', classification: 'historical', nullable: true },
    ],
  },
  purchase_return_items: {
    name: 'purchase_return_items',
    orderBy: 'return_id ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'return_id', kind: 'string' },
      { name: 'purchase_item_id', kind: 'string' },
      { name: 'product_id', kind: 'string' },
      { name: 'product_name', kind: 'string' },
      { name: 'quantity', kind: 'number' },
      { name: 'refund_amount', kind: 'number' },
    ],
    relationships: [
      { column: 'return_id', targetTable: 'purchase_returns', classification: 'mandatory', nullable: false },
      { column: 'purchase_item_id', targetTable: 'purchase_items', classification: 'mandatory', nullable: false },
      { column: 'product_id', targetTable: 'products', classification: 'historical', nullable: false },
    ],
  },
  payment_transactions: {
    name: 'payment_transactions',
    orderBy: 'created_at ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'invoice_id', kind: 'nullable_string', defaultVal: null },
      { name: 'invoice_number', kind: 'string' },
      { name: 'method', kind: 'string' },
      { name: 'provider', kind: 'string' },
      { name: 'amount', kind: 'number' },
      { name: 'fee_amount', kind: 'number', defaultVal: 0 },
      { name: 'net_amount', kind: 'number' },
      { name: 'reference_code', kind: 'string', defaultVal: '' },
      { name: 'status', kind: 'string', defaultVal: 'settled' },
      { name: 'created_at', kind: 'string' },
      { name: 'treasury_id', kind: 'nullable_string', defaultVal: null },
      { name: 'treasury_name', kind: 'string', defaultVal: '' },
      { name: 'partner_id', kind: 'nullable_string', defaultVal: null },
    ],
    relationships: [
      { column: 'invoice_id', targetTable: 'invoices', classification: 'optional', nullable: true },
      { column: 'treasury_id', targetTable: 'treasuries', classification: 'historical', nullable: true },
      { column: 'partner_id', targetTable: 'customers|suppliers', classification: 'polymorphic', nullable: true },
    ],
  },
  security_audit_logs: {
    name: 'security_audit_logs',
    orderBy: 'timestamp ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'timestamp', kind: 'string' },
      { name: 'actor_user_id', kind: 'string' },
      { name: 'actor_name', kind: 'string' },
      { name: 'action', kind: 'string' },
      { name: 'category', kind: 'string' },
      { name: 'target', kind: 'string', defaultVal: '' },
      { name: 'details', kind: 'string', defaultVal: '' },
    ],
    relationships: [
      { column: 'actor_user_id', targetTable: 'staff_users|system', classification: 'polymorphic', nullable: false },
    ],
  },
  inventory_cost_transactions: {
    name: 'inventory_cost_transactions',
    orderBy: 'created_at ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'product_id', kind: 'string' },
      { name: 'activity_id', kind: 'string' },
      { name: 'movement_type', kind: 'string' },
      { name: 'source_type', kind: 'string' },
      { name: 'source_id', kind: 'string' },
      { name: 'quantity_delta', kind: 'number' },
      { name: 'value_delta', kind: 'number' },
      { name: 'unit_cost', kind: 'number', defaultVal: 0 },
      { name: 'actor_name', kind: 'string', defaultVal: '' },
      { name: 'notes', kind: 'string', defaultVal: '' },
      { name: 'created_at', kind: 'string' },
    ],
    relationships: [
      { column: 'product_id', targetTable: 'products', classification: 'mandatory', nullable: false },
    ],
  },
  inventory_cost_migration_issues: {
    name: 'inventory_cost_migration_issues',
    orderBy: 'created_at ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'product_id', kind: 'string' },
      { name: 'issue_code', kind: 'string' },
      { name: 'expected_qty', kind: 'number', defaultVal: 0 },
      { name: 'observed_qty', kind: 'number', defaultVal: 0 },
      { name: 'details', kind: 'string', defaultVal: '' },
      { name: 'status', kind: 'string', defaultVal: 'open' },
      { name: 'created_at', kind: 'string' },
      { name: 'resolved_at', kind: 'nullable_string', defaultVal: null },
    ],
    relationships: [
      { column: 'product_id', targetTable: 'products', classification: 'mandatory', nullable: false },
    ],
  },
  inventory_cost_layers: {
    name: 'inventory_cost_layers',
    orderBy: 'received_at ASC, sequence_no ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'product_id', kind: 'string' },
      { name: 'activity_id', kind: 'string' },
      { name: 'source_type', kind: 'string' },
      { name: 'source_id', kind: 'string' },
      { name: 'source_line_id', kind: 'nullable_string', defaultVal: null },
      { name: 'batch_id', kind: 'nullable_string', defaultVal: null },
      { name: 'received_at', kind: 'string' },
      { name: 'sequence_no', kind: 'integer', defaultVal: 0 },
      { name: 'original_qty', kind: 'number' },
      { name: 'remaining_qty', kind: 'number' },
      { name: 'unit_cost', kind: 'number' },
      { name: 'original_value', kind: 'number' },
      { name: 'remaining_value', kind: 'number' },
      { name: 'created_at', kind: 'string' },
    ],
    relationships: [
      { column: 'product_id', targetTable: 'products', classification: 'mandatory', nullable: false },
      { column: 'batch_id', targetTable: 'product_batches', classification: 'optional', nullable: true },
    ],
  },
  inventory_cost_allocations: {
    name: 'inventory_cost_allocations',
    orderBy: 'created_at ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'invoice_id', kind: 'string' },
      { name: 'invoice_item_id', kind: 'string' },
      { name: 'layer_id', kind: 'nullable_string', defaultVal: null },
      { name: 'quantity', kind: 'number' },
      { name: 'unit_cost', kind: 'number' },
      { name: 'total_cost', kind: 'number' },
      { name: 'valuation_method', kind: 'string' },
      { name: 'created_at', kind: 'string' },
    ],
    relationships: [
      { column: 'invoice_id', targetTable: 'invoices', classification: 'mandatory', nullable: false },
      { column: 'invoice_item_id', targetTable: 'invoice_items', classification: 'mandatory', nullable: false },
      { column: 'layer_id', targetTable: 'inventory_cost_layers', classification: 'optional', nullable: true },
    ],
  },
  inventory_batch_issue_allocations: {
    name: 'inventory_batch_issue_allocations',
    orderBy: 'created_at ASC, id ASC',
    columns: [
      { name: 'id', kind: 'string' },
      { name: 'invoice_id', kind: 'string' },
      { name: 'invoice_item_id', kind: 'string' },
      { name: 'batch_id', kind: 'string' },
      { name: 'quantity', kind: 'number' },
      { name: 'created_at', kind: 'string' },
    ],
    relationships: [
      { column: 'invoice_id', targetTable: 'invoices', classification: 'mandatory', nullable: false },
      { column: 'invoice_item_id', targetTable: 'invoice_items', classification: 'mandatory', nullable: false },
      { column: 'batch_id', targetTable: 'product_batches', classification: 'mandatory', nullable: false },
    ],
  },
};

export interface BackupCollectionManifestEntry {
  count: number;
  sha256: string;
}

export interface BackupV2Payload {
  appId: typeof BACKUP_APP_ID;
  formatVersion: typeof BACKUP_FORMAT_VERSION;
  appVersion: string;
  exportedAt: string;
  schemaVersion: number;
  dbDriver: 'sqlite';
  backupScope: 'full_store_snapshot';
  metadata: {
    storeName: string;
    activityId: string;
    exportedByUserId: string;
    exportedByName: string;
    encryptionMode: 'encrypted' | 'unencrypted';
    securityWarning?: string;
    includesPinHashes: true;
    redactedSecrets: string[];
    ledgerChainIntactAtExport: boolean;
    invoiceCountAtExport: number;
    lastInvoiceHashAtExport: string;
    machineFingerprintHint: string;
  };
  manifest: {
    checksumNote: 'sha256_is_corruption_detection_only_not_authenticity';
    collections: Record<BackupTableName, BackupCollectionManifestEntry>;
    totalRecords: number;
    payloadSha256: string;
  };
  collections: Record<BackupTableName, Array<Record<string, unknown>>>;
}

export interface EncryptedBackupEnvelope {
  appId: typeof BACKUP_APP_ID;
  formatVersion: typeof BACKUP_FORMAT_VERSION;
  encrypted: true;
  cipher: 'aes-256-gcm';
  kdf: {
    algorithm: 'scrypt';
    N: number;
    r: number;
    p: number;
    keyLen: number;
    salt: string;
  };
  iv: string;
  authTag: string;
  aad: string;
  exportedAt: string;
  storeNameHint: string;
  ciphertext: string;
}

export interface BackupValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  table?: BackupTableName;
  recordId?: string;
  field?: string;
  message: string;
}

export interface ChainVerificationEvidence {
  invoiceCount: number;
  originalFirstPrevHash: string;
  originalLastRowHash: string;
  originalChainLinksIntact: boolean;
  localHmacVerified: boolean;
  crossMachineDetected: boolean;
  recomputeRequested: boolean;
  resealed: boolean;
  recomputedLastRowHash?: string;
  exportMachineFingerprintHint?: string;
  targetMachineFingerprint: string;
}

export interface BackupValidationReport {
  valid: boolean;
  encrypted: boolean;
  formatDetected: 'v2_plaintext' | 'v2_encrypted' | 'legacy_v1' | 'unknown';
  formatVersion: string | null;
  schemaVersion: number | null;
  totalRecords: number;
  tableCounts: Record<string, number>;
  errors: BackupValidationIssue[];
  warnings: BackupValidationIssue[];
  chainEvidence: ChainVerificationEvidence | null;
}

export interface ExportBackupOptions {
  mode: 'encrypted' | 'unencrypted';
  password?: string;
  confirmUnencrypted?: boolean;
  appVersion?: string;
}

export interface RestoreBackupOptions {
  password?: string;
  recomputeLedgerChainOnCrossMachine?: boolean;
  actorUserId?: string;
  actorName?: string;
  backupBaseDir: string;
  /** Strictly internal test hook to simulate a mid-transaction DB fault for atomic rollback tests. */
  _testFailBeforeCommit?: () => void;
  /** Strictly internal test hook to simulate archive corruption/tampering between write and read-back verification. */
  _testAfterArchiveWrite?: (archivePath: string) => void;
}

export interface DurableAuditWriteResult {
  ok: boolean;
  logPath: string;
  errorMessage?: string;
}

export interface ArchiveWriteResult {
  archiveFileName: string;
  resolvedPath: string;
  encryptedAtRest: boolean;
  byteLength: number;
}

export interface RestoreBackupResult {
  ok: true;
  requiresFreshLogin: true;
  restoreOperationId: string;
  formatVersion: string;
  schemaVersion: number;
  encrypted: boolean;
  totalRecords: number;
  tableCounts: Record<BackupTableName, number>;
  restoredCounts: Record<string, number>;
  preRestoreArchiveFile: string | null;
  archiveEncryptedAtRest: boolean;
  externalAuditStatus: 'persisted' | 'failed';
  externalAuditPersisted: boolean;
  externalAuditError?: string;
  crossMachineResealed: boolean;
  chainEvidence: ChainVerificationEvidence;
  warnings: BackupValidationIssue[];
}

export class BackupArchiveError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'BackupArchiveError';
    this.code = code;
  }
}

export class BackupValidationError extends Error {
  public readonly code: string;
  public readonly report: BackupValidationReport;

  constructor(code: string, message: string, report: BackupValidationReport) {
    super(message);
    this.name = 'BackupValidationError';
    this.code = code;
    this.report = report;
  }
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function canonicalizeValue(val: unknown): unknown {
  if (Array.isArray(val)) {
    return val.map(canonicalizeValue);
  }
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(val as Record<string, unknown>).sort()) {
      if (!BLOCKED_KEYS.has(key)) {
        out[key] = canonicalizeValue((val as Record<string, unknown>)[key]);
      }
    }
    return out;
  }
  return val;
}

export function canonicalJsonStringify(val: unknown): string {
  return JSON.stringify(canonicalizeValue(val));
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

function computePayloadDigest(
  collections: Record<BackupTableName, Array<Record<string, unknown>>>,
  manifestCollections: Record<BackupTableName, BackupCollectionManifestEntry>
): string {
  return sha256Hex(canonicalJsonStringify({ manifestCollections, collections }));
}

function normalizeColumnForExport(raw: unknown, spec: ColumnSpec): unknown {
  if (raw === undefined || raw === null) {
    if (spec.kind === 'nullable_string' || spec.kind === 'nullable_number') {
      return null;
    }
    if (spec.defaultVal !== undefined) return spec.defaultVal;
    return spec.kind === 'string' ? '' : 0;
  }
  switch (spec.kind) {
    case 'string':
      return String(raw);
    case 'nullable_string':
      return String(raw);
    case 'number': {
      const n = Number(raw);
      return Number.isFinite(n) ? n : 0;
    }
    case 'nullable_number': {
      const n = Number(raw);
      return Number.isFinite(n) ? n : null;
    }
    case 'integer': {
      const n = Number(raw);
      return Number.isFinite(n) ? Math.trunc(n) : 0;
    }
    case 'boolean_int':
      return Number(raw) ? 1 : 0;
  }
}

function validateAndCoerceColumn(
  raw: unknown,
  spec: ColumnSpec,
  table: BackupTableName,
  rowId: string,
  errors: BackupValidationIssue[]
): unknown {
  if (raw === undefined) {
    if (spec.defaultVal !== undefined) return spec.defaultVal;
    errors.push({
      code: 'MISSING_REQUIRED_FIELD',
      severity: 'error',
      table,
      recordId: rowId,
      field: spec.name,
      message: `الحقل "${spec.name}" مفقود في الجدول "${table}" (سجل ${rowId}).`,
    });
    return null;
  }
  if (raw === null) {
    if (spec.kind === 'nullable_string' || spec.kind === 'nullable_number') return null;
    if (spec.defaultVal !== undefined && spec.defaultVal !== null) return spec.defaultVal;
    errors.push({
      code: 'INVALID_NULL_FIELD',
      severity: 'error',
      table,
      recordId: rowId,
      field: spec.name,
      message: `الحقل "${spec.name}" لا يمكن أن يكون فارغاً (null) في الجدول "${table}" (سجل ${rowId}).`,
    });
    return null;
  }

  switch (spec.kind) {
    case 'string':
    case 'nullable_string': {
      if (typeof raw !== 'string') {
        errors.push({
          code: 'INVALID_FIELD_TYPE',
          severity: 'error',
          table,
          recordId: rowId,
          field: spec.name,
          message: `الحقل "${spec.name}" يجب أن يكون نصاً في الجدول "${table}" (سجل ${rowId}).`,
        });
        return '';
      }
      return raw;
    }
    case 'number':
    case 'nullable_number': {
      if (typeof raw !== 'number' || !Number.isFinite(raw)) {
        errors.push({
          code: 'INVALID_FIELD_TYPE',
          severity: 'error',
          table,
          recordId: rowId,
          field: spec.name,
          message: `الحقل "${spec.name}" يجب أن يكون رقماً صالحاً في الجدول "${table}" (سجل ${rowId}).`,
        });
        return 0;
      }
      return raw;
    }
    case 'integer': {
      if (typeof raw !== 'number' || !Number.isInteger(raw)) {
        errors.push({
          code: 'INVALID_FIELD_TYPE',
          severity: 'error',
          table,
          recordId: rowId,
          field: spec.name,
          message: `الحقل "${spec.name}" يجب أن يكون عدداً صحيحاً في الجدول "${table}" (سجل ${rowId}).`,
        });
        return 0;
      }
      return raw;
    }
    case 'boolean_int': {
      if (typeof raw === 'boolean') return raw ? 1 : 0;
      if (raw === 0 || raw === 1) return raw;
      errors.push({
        code: 'INVALID_FIELD_TYPE',
        severity: 'error',
        table,
        recordId: rowId,
        field: spec.name,
        message: `الحقل "${spec.name}" يجب أن يكون 0 أو 1 أو قيمة منطقية في الجدول "${table}" (سجل ${rowId}).`,
      });
      return 0;
    }
  }
}

export function getBackupBaseDir(dbPath: string, defaultDataDir: string): string {
  if (process.env.TAJIRPRO_BACKUP_DIR && process.env.TAJIRPRO_BACKUP_DIR.trim()) {
    return path.resolve(process.env.TAJIRPRO_BACKUP_DIR.trim());
  }
  if (process.env.SQLITE_PATH && process.env.SQLITE_PATH.trim()) {
    return path.dirname(dbPath);
  }
  return defaultDataDir;
}

function chmodSafe(targetPath: string, mode: number): void {
  if (process.platform === 'win32') return;
  try {
    fs.chmodSync(targetPath, mode);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOSYS' || code === 'EOPNOTSUPP' || code === 'ENOTSUP') {
      return;
    }
    throw err;
  }
}

function fsyncDirBestEffort(dirPath: string): void {
  if (process.platform === 'win32') return;
  let dirFd: number | null = null;
  try {
    dirFd = fs.openSync(dirPath, 'r');
    fs.fsyncSync(dirFd);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (
      code === 'EINVAL' ||
      code === 'EISDIR' ||
      code === 'EBADF' ||
      code === 'EPERM' ||
      code === 'EACCES' ||
      code === 'ENOSYS' ||
      code === 'ENOTSUP'
    ) {
      return;
    }
    throw err;
  } finally {
    if (dirFd !== null) {
      try {
        fs.closeSync(dirFd);
      } catch {
        // Ignore close cleanup error
      }
    }
  }
}

function writeAllBytesSync(fd: number, buf: Buffer): void {
  let offset = 0;
  while (offset < buf.length) {
    const written = fs.writeSync(fd, buf, offset, buf.length - offset);
    if (written <= 0) {
      throw new Error('تعذر إكمال كتابة البيانات على القرص.');
    }
    offset += written;
  }
}

/**
 * Atomically writes a protected archive JSON document inside <backupBaseDir>/archives
 * using 0700 directory / 0600 file permissions, temp-file write + fsync + rename.
 */
export function writeAtomicProtectedArchiveFile(
  backupBaseDir: string,
  fileName: string,
  documentObj: unknown
): { resolvedPath: string; archivesDir: string; byteLength: number } {
  const archivesDir = path.resolve(backupBaseDir, 'archives');
  fs.mkdirSync(archivesDir, { recursive: true, mode: 0o700 });
  chmodSafe(archivesDir, 0o700);

  const safeName = path.basename(fileName);
  if (!safeName || safeName !== fileName) {
    throw new BackupArchiveError('PRE_RESTORE_ARCHIVE_FAILED', 'اسم ملف الأرشيف غير صالح.');
  }

  const resolvedPath = path.resolve(archivesDir, safeName);
  if (!resolvedPath.startsWith(archivesDir + path.sep)) {
    throw new BackupArchiveError('PRE_RESTORE_ARCHIVE_FAILED', 'مسار ملف الأرشيف خارج النطاق المسموح.');
  }

  const tmpName = `.${safeName}.tmp-${crypto.randomBytes(4).toString('hex')}`;
  const tmpPath = path.resolve(archivesDir, tmpName);
  const payloadBytes = Buffer.from(JSON.stringify(documentObj, null, 2), 'utf8');

  let fd: number | null = null;
  try {
    fd = fs.openSync(tmpPath, 'wx', 0o600);
    writeAllBytesSync(fd, payloadBytes);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    chmodSafe(tmpPath, 0o600);
    fs.renameSync(tmpPath, resolvedPath);
    chmodSafe(resolvedPath, 0o600);
    fsyncDirBestEffort(archivesDir);
  } catch (err) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore cleanup error
      }
    }
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup error
    }
    throw err;
  }

  return { resolvedPath, archivesDir, byteLength: payloadBytes.length };
}

export function appendDurableRestoreAudit(
  backupBaseDir: string,
  entry: {
    timestamp: string;
    restoreOperationId?: string;
    outcome: 'success' | 'rejected' | 'rolled_back' | 'export_success' | 'export_rejected';
    actorUserId: string;
    actorName: string;
    formatVersion?: string | null;
    encrypted?: boolean;
    totalRecords?: number;
    preRestoreArchiveFile?: string | null;
    crossMachineResealed?: boolean;
    chainEvidence?: ChainVerificationEvidence | null;
    code?: string;
    details: string;
  }
): DurableAuditWriteResult {
  const logPath = path.resolve(backupBaseDir, 'restore-audit.jsonl');
  let fd: number | null = null;
  try {
    fs.mkdirSync(backupBaseDir, { recursive: true });
    const lineBuf = Buffer.from(`${JSON.stringify(entry)}\n`, 'utf8');
    fd = fs.openSync(logPath, 'a', 0o600);
    writeAllBytesSync(fd, lineBuf);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    chmodSafe(logPath, 0o600);
    fsyncDirBestEffort(path.dirname(logPath));
    return { ok: true, logPath };
  } catch (err) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore cleanup error
      }
    }
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`[TajirPro Audit] Failed to append external restore audit (${logPath}): ${errorMessage}`);
    return { ok: false, logPath, errorMessage };
  }
}

const BACKUP_SCRYPT_N = 32768;
const BACKUP_SCRYPT_R = 8;
const BACKUP_SCRYPT_P = 1;
const BACKUP_SCRYPT_KEY_LEN = 32;

function deriveScryptKeyAsync(
  password: string,
  salt: Buffer,
  keyLen: number,
  params: { N: number; r: number; p: number; maxmem: number }
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keyLen, params, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

function sealPayloadWithKey(
  payload: BackupV2Payload,
  key: Buffer,
  salt: Buffer,
  kdfParams: { N: number; r: number; p: number; keyLen: number }
): EncryptedBackupEnvelope {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(BACKUP_ENC_AAD, 'utf8'));
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encryptedBuf = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    appId: BACKUP_APP_ID,
    formatVersion: BACKUP_FORMAT_VERSION,
    encrypted: true,
    cipher: 'aes-256-gcm',
    kdf: {
      algorithm: 'scrypt',
      N: kdfParams.N,
      r: kdfParams.r,
      p: kdfParams.p,
      keyLen: kdfParams.keyLen,
      salt: salt.toString('base64'),
    },
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    aad: BACKUP_ENC_AAD,
    exportedAt: payload.exportedAt,
    storeNameHint: payload.metadata.storeName,
    ciphertext: encryptedBuf.toString('base64'),
  };
}

function parseEnvelopeForDecryption(
  envelope: Record<string, unknown>,
  password: string
): {
  cleanPass: string;
  salt: Buffer;
  iv: Buffer;
  authTag: Buffer;
  ciphertext: Buffer;
  N: number;
  r: number;
  p: number;
  keyLen: number;
} {
  const cleanPass = String(password || '');
  if (!cleanPass) {
    throw new Error('هذا الملف مشفر بكلمة مرور. يرجى إدخال كلمة مرور فك التشفير.');
  }
  if (
    envelope.appId !== BACKUP_APP_ID ||
    envelope.formatVersion !== BACKUP_FORMAT_VERSION ||
    envelope.cipher !== 'aes-256-gcm' ||
    envelope.aad !== BACKUP_ENC_AAD
  ) {
    throw new Error('ترويسة النسخة المشفرة غير صالحة أو غير متوافقة.');
  }
  const kdf = envelope.kdf;
  if (!isPlainObject(kdf) || kdf.algorithm !== 'scrypt') {
    throw new Error('خوارزمية اشتقاق المفتاح (KDF) غير مدعومة.');
  }
  const N = Number(kdf.N);
  const r = Number(kdf.r);
  const p = Number(kdf.p);
  const keyLen = Number(kdf.keyLen);
  if (
    !Number.isInteger(N) ||
    N < 1024 ||
    N > 131072 ||
    (N & (N - 1)) !== 0 ||
    !Number.isInteger(r) ||
    r < 1 ||
    r > 16 ||
    !Number.isInteger(p) ||
    p < 1 ||
    p > 4 ||
    keyLen !== 32
  ) {
    throw new Error('معاملات التشفير (scrypt) غير صالحة أو خارج النطاق الآمن.');
  }

  if (
    typeof kdf.salt !== 'string' ||
    typeof envelope.iv !== 'string' ||
    typeof envelope.authTag !== 'string' ||
    typeof envelope.ciphertext !== 'string'
  ) {
    throw new Error('حقول التشفير الأساسية غير مكتملة أو تالفة.');
  }

  const salt = Buffer.from(kdf.salt, 'base64');
  const iv = Buffer.from(envelope.iv, 'base64');
  const authTag = Buffer.from(envelope.authTag, 'base64');
  const ciphertext = Buffer.from(envelope.ciphertext, 'base64');

  if (salt.length < 16 || iv.length !== 12 || authTag.length !== 16 || ciphertext.length === 0) {
    throw new Error('بيانات التشفير (IV / AuthTag / Salt) تالفة أو غير مكتملة.');
  }

  return { cleanPass, salt, iv, authTag, ciphertext, N, r, p, keyLen };
}

function openEnvelopeWithKey(
  ciphertext: Buffer,
  iv: Buffer,
  authTag: Buffer,
  key: Buffer
): unknown {
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(BACKUP_ENC_AAD, 'utf8'));
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  return JSON.parse(decrypted);
}

export function encryptBackupPayload(
  payload: BackupV2Payload,
  password: string
): EncryptedBackupEnvelope {
  const cleanPass = String(password || '');
  if (cleanPass.length < 8) {
    throw new Error('كلمة مرور تشفير النسخة الاحتياطية يجب أن لا تقل عن 8 أحرف.');
  }

  const salt = crypto.randomBytes(32);
  const key = crypto.scryptSync(cleanPass, salt, BACKUP_SCRYPT_KEY_LEN, {
    N: BACKUP_SCRYPT_N,
    r: BACKUP_SCRYPT_R,
    p: BACKUP_SCRYPT_P,
    maxmem: 64 * 1024 * 1024,
  });
  return sealPayloadWithKey(payload, key, salt, {
    N: BACKUP_SCRYPT_N,
    r: BACKUP_SCRYPT_R,
    p: BACKUP_SCRYPT_P,
    keyLen: BACKUP_SCRYPT_KEY_LEN,
  });
}

export async function encryptBackupPayloadAsync(
  payload: BackupV2Payload,
  password: string
): Promise<EncryptedBackupEnvelope> {
  const cleanPass = String(password || '');
  if (cleanPass.length < 8) {
    throw new Error('كلمة مرور تشفير النسخة الاحتياطية يجب أن لا تقل عن 8 أحرف.');
  }

  const salt = crypto.randomBytes(32);
  const key = await deriveScryptKeyAsync(cleanPass, salt, BACKUP_SCRYPT_KEY_LEN, {
    N: BACKUP_SCRYPT_N,
    r: BACKUP_SCRYPT_R,
    p: BACKUP_SCRYPT_P,
    maxmem: 64 * 1024 * 1024,
  });
  return sealPayloadWithKey(payload, key, salt, {
    N: BACKUP_SCRYPT_N,
    r: BACKUP_SCRYPT_R,
    p: BACKUP_SCRYPT_P,
    keyLen: BACKUP_SCRYPT_KEY_LEN,
  });
}

export function decryptBackupEnvelope(
  envelope: Record<string, unknown>,
  password: string
): unknown {
  const parsed = parseEnvelopeForDecryption(envelope, password);
  const key = crypto.scryptSync(parsed.cleanPass, parsed.salt, parsed.keyLen, {
    N: parsed.N,
    r: parsed.r,
    p: parsed.p,
    maxmem: 128 * 1024 * 1024,
  });
  return openEnvelopeWithKey(parsed.ciphertext, parsed.iv, parsed.authTag, key);
}

export async function decryptBackupEnvelopeAsync(
  envelope: Record<string, unknown>,
  password: string
): Promise<unknown> {
  const parsed = parseEnvelopeForDecryption(envelope, password);
  const key = await deriveScryptKeyAsync(parsed.cleanPass, parsed.salt, parsed.keyLen, {
    N: parsed.N,
    r: parsed.r,
    p: parsed.p,
    maxmem: 128 * 1024 * 1024,
  });
  return openEnvelopeWithKey(parsed.ciphertext, parsed.iv, parsed.authTag, key);
}

function buildBackupPayload(
  db: Database.Database,
  options: ExportBackupOptions,
  actor: { id: string; name: string },
  meta: { ledgerChainIntact: boolean; appVersion?: string }
): BackupV2Payload {
  if (options.mode !== 'encrypted' && options.mode !== 'unencrypted') {
    throw new Error('يجب تحديد وضع التصدير صراحة: مشفر (encrypted) أو غير مشفر (unencrypted).');
  }
  if (options.mode === 'unencrypted' && options.confirmUnencrypted !== true) {
    throw new Error(
      'تصدير نسخة احتياطية غير مشفرة يتطلب تأكيداً صريحاً للتحذير الأمني أو اختيار التشفير بكلمة مرور.'
    );
  }
  if (options.mode === 'encrypted' && (!options.password || options.password.length < 8)) {
    throw new Error('كلمة مرور تشفير النسخة الاحتياطية مطلوبة ويجب أن لا تقل عن 8 أحرف.');
  }

  const collections = {} as Record<BackupTableName, Array<Record<string, unknown>>>;
  const manifestCollections = {} as Record<BackupTableName, BackupCollectionManifestEntry>;
  let totalRecords = 0;

  for (const tableName of BACKUP_TABLE_NAMES) {
    const spec = TABLE_SPECS[tableName];
    const colList = spec.columns.map((c) => c.name).join(', ');
    const rawRows = db
      .prepare(`SELECT ${colList} FROM ${tableName} ORDER BY ${spec.orderBy}`)
      .all() as Array<Record<string, unknown>>;

    const normalizedRows = rawRows.map((row) => {
      const out: Record<string, unknown> = {};
      for (const col of spec.columns) {
        out[col.name] = normalizeColumnForExport(row[col.name], col);
      }
      return out;
    });

    collections[tableName] = normalizedRows;
    manifestCollections[tableName] = {
      count: normalizedRows.length,
      sha256: sha256Hex(canonicalJsonStringify(normalizedRows)),
    };
    totalRecords += normalizedRows.length;
  }

  const settingsRow = collections.store_settings[0] || {};
  const invoices = collections.invoices;
  const lastInvoiceHash =
    invoices.length > 0 ? String(invoices[invoices.length - 1].row_hash || GENESIS_HASH) : GENESIS_HASH;
  const fp = getMachineFingerprint();

  return {
    appId: BACKUP_APP_ID,
    formatVersion: BACKUP_FORMAT_VERSION,
    appVersion: options.appVersion || meta.appVersion || '1.0.0',
    exportedAt: new Date().toISOString(),
    schemaVersion: BACKUP_SCHEMA_VERSION,
    dbDriver: 'sqlite',
    backupScope: 'full_store_snapshot',
    metadata: {
      storeName: String(settingsRow.store_name || 'TajirPro Store'),
      activityId: String(settingsRow.activity_id || 'grocery'),
      exportedByUserId: actor.id,
      exportedByName: actor.name,
      encryptionMode: options.mode,
      ...(options.mode === 'unencrypted'
        ? { securityWarning: BACKUP_UNENCRYPTED_SECURITY_WARNING }
        : {}),
      includesPinHashes: true,
      redactedSecrets: [
        'store_settings.auth_secret',
        'store_settings.license_key',
        'store_settings.mysql_config_json',
        'filesystem:.tajirpro-keys/*',
        'env.*',
      ],
      ledgerChainIntactAtExport: Boolean(meta.ledgerChainIntact),
      invoiceCountAtExport: invoices.length,
      lastInvoiceHashAtExport: lastInvoiceHash,
      machineFingerprintHint: fp.slice(0, 12),
    },
    manifest: {
      checksumNote: 'sha256_is_corruption_detection_only_not_authenticity',
      collections: manifestCollections,
      totalRecords,
      payloadSha256: computePayloadDigest(collections, manifestCollections),
    },
    collections,
  };
}

export function exportFullBackup(
  db: Database.Database,
  options: ExportBackupOptions,
  actor: { id: string; name: string },
  meta: { ledgerChainIntact: boolean; appVersion?: string }
): BackupV2Payload | EncryptedBackupEnvelope {
  const payload = buildBackupPayload(db, options, actor, meta);
  if (options.mode === 'encrypted') {
    return encryptBackupPayload(payload, options.password!);
  }
  return payload;
}

export async function exportFullBackupAsync(
  db: Database.Database,
  options: ExportBackupOptions,
  actor: { id: string; name: string },
  meta: { ledgerChainIntact: boolean; appVersion?: string }
): Promise<BackupV2Payload | EncryptedBackupEnvelope> {
  const payload = buildBackupPayload(db, options, actor, meta);
  if (options.mode === 'encrypted') {
    return encryptBackupPayloadAsync(payload, options.password!);
  }
  return payload;
}

function emptyReport(
  formatDetected: BackupValidationReport['formatDetected'] = 'unknown',
  encrypted = false
): BackupValidationReport {
  return {
    valid: false,
    encrypted,
    formatDetected,
    formatVersion: null,
    schemaVersion: null,
    totalRecords: 0,
    tableCounts: {},
    errors: [],
    warnings: [],
    chainEvidence: null,
  };
}

function isLegacyV1Object(obj: Record<string, unknown>): boolean {
  if (obj.formatVersion !== undefined || obj.appId !== undefined) return false;
  const v1Signals = ['exportedAt', 'settings', 'products', 'invoices', 'customers', 'suppliers'];
  return v1Signals.some((k) => k in obj);
}

function preValidateRawEnvelope(rawInput: unknown): {
  rawObj: Record<string, unknown>;
  isEncrypted: boolean;
} {
  if (rawInput === null || rawInput === undefined || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    const report = emptyReport();
    report.errors.push({
      code: 'INVALID_TOP_LEVEL_TYPE',
      severity: 'error',
      message: 'ملف النسخة الاحتياطية غير صالح: يجب أن يكون كائن JSON وليس مصفوفة أو قيمة أولية.',
    });
    throw new BackupValidationError('INVALID_TOP_LEVEL_TYPE', report.errors[0].message, report);
  }

  const rawObj = rawInput as Record<string, unknown>;

  if (isLegacyV1Object(rawObj)) {
    const report = emptyReport('legacy_v1');
    report.errors.push({
      code: 'LEGACY_V1_UNSUPPORTED',
      severity: 'error',
      message:
        'نسخة v1 القديمة غير مدعومة في الاستعادة الكاملة لأنها تفتقد بيانات الخزائن والموظفين والورديات والنماذج. يرجى استخدام نسخة v2 كاملة.',
    });
    throw new BackupValidationError('LEGACY_V1_UNSUPPORTED', report.errors[0].message, report);
  }

  const isEncrypted = rawObj.encrypted === true || rawObj.cipher === 'aes-256-gcm';
  return { rawObj, isEncrypted };
}

function buildDecryptValidationError(err: unknown): BackupValidationError {
  const report = emptyReport('v2_encrypted', true);
  const msg =
    err instanceof Error && err.message.includes('كلمة مرور')
      ? err.message
      : 'فشل فك تشفير النسخة الاحتياطية: كلمة المرور غير صحيحة أو تم تعديل/تلف الملف المشفر.';
  report.errors.push({
    code: 'BACKUP_DECRYPT_FAILED',
    severity: 'error',
    message: msg,
  });
  return new BackupValidationError('BACKUP_DECRYPT_FAILED', msg, report);
}

export function validateAndPrepareBackup(
  rawInput: unknown,
  options: { password?: string; recomputeLedgerChainOnCrossMachine?: boolean } = {}
): {
  report: BackupValidationReport;
  payload: BackupV2Payload;
  coercedCollections: Record<BackupTableName, Array<Record<string, unknown>>>;
  resealedInvoices: Array<{ id: string; prevHash: string; rowHash: string }> | null;
} {
  const { rawObj, isEncrypted } = preValidateRawEnvelope(rawInput);

  let candidate: unknown = rawObj;
  if (isEncrypted) {
    try {
      candidate = decryptBackupEnvelope(rawObj, options.password || '');
    } catch (err) {
      throw buildDecryptValidationError(err);
    }
  }

  return validatePreparedObject(candidate, isEncrypted, options);
}

export async function validateAndPrepareBackupAsync(
  rawInput: unknown,
  options: { password?: string; recomputeLedgerChainOnCrossMachine?: boolean } = {}
): Promise<{
  report: BackupValidationReport;
  payload: BackupV2Payload;
  coercedCollections: Record<BackupTableName, Array<Record<string, unknown>>>;
  resealedInvoices: Array<{ id: string; prevHash: string; rowHash: string }> | null;
}> {
  const { rawObj, isEncrypted } = preValidateRawEnvelope(rawInput);

  let candidate: unknown = rawObj;
  if (isEncrypted) {
    try {
      candidate = await decryptBackupEnvelopeAsync(rawObj, options.password || '');
    } catch (err) {
      throw buildDecryptValidationError(err);
    }
  }

  return validatePreparedObject(candidate, isEncrypted, options);
}

function validatePreparedObject(
  candidate: unknown,
  wasEncrypted: boolean,
  options: { password?: string; recomputeLedgerChainOnCrossMachine?: boolean } = {}
): {
  report: BackupValidationReport;
  payload: BackupV2Payload;
  coercedCollections: Record<BackupTableName, Array<Record<string, unknown>>>;
  resealedInvoices: Array<{ id: string; prevHash: string; rowHash: string }> | null;
} {

  if (!isPlainObject(candidate)) {
    const report = emptyReport(wasEncrypted ? 'v2_encrypted' : 'unknown', wasEncrypted);
    report.errors.push({
      code: 'INVALID_PAYLOAD_STRUCTURE',
      severity: 'error',
      message: 'محتوى النسخة الاحتياطية المفكوك غير صالح.',
    });
    throw new BackupValidationError('INVALID_PAYLOAD_STRUCTURE', report.errors[0].message, report);
  }

  const report = emptyReport(wasEncrypted ? 'v2_encrypted' : 'v2_plaintext', wasEncrypted);
  const obj = candidate as Record<string, unknown>;
  report.formatVersion = typeof obj.formatVersion === 'string' ? obj.formatVersion : null;
  report.schemaVersion = typeof obj.schemaVersion === 'number' ? obj.schemaVersion : null;

  if (obj.appId !== BACKUP_APP_ID) {
    report.errors.push({
      code: 'INVALID_APP_ID',
      severity: 'error',
      message: 'معرف التطبيق في النسخة الاحتياطية غير مطابق لـ TajirPro.',
    });
  }

  const formatVer = typeof obj.formatVersion === 'string' ? obj.formatVersion : '';
  const majorVer = Number(formatVer.split('.')[0]);
  if (!formatVer || !Number.isInteger(majorVer) || majorVer !== 2) {
    report.errors.push({
      code: 'UNSUPPORTED_FORMAT_VERSION',
      severity: 'error',
      message: `إصدار تنسيق النسخة الاحتياطية (${formatVer || 'غير معروف'}) غير مدعوم. الإصدار المدعوم هو 2.x.`,
    });
  }

  if (
    typeof obj.schemaVersion !== 'number' ||
    !Number.isInteger(obj.schemaVersion) ||
    obj.schemaVersion < 1 ||
    obj.schemaVersion > BACKUP_SCHEMA_VERSION
  ) {
    report.errors.push({
      code: 'UNSUPPORTED_SCHEMA_VERSION',
      severity: 'error',
      message: `إصدار مخطط قاعدة البيانات (${String(obj.schemaVersion)}) غير متوافق مع هذا الإصدار.`,
    });
  }

  if (typeof obj.exportedAt !== 'string' || Number.isNaN(Date.parse(obj.exportedAt))) {
    report.errors.push({
      code: 'INVALID_EXPORTED_AT',
      severity: 'error',
      message: 'تاريخ تصدير النسخة الاحتياطية (exportedAt) غير صالح.',
    });
  }

  if (!isPlainObject(obj.manifest) || !isPlainObject(obj.manifest.collections)) {
    report.errors.push({
      code: 'MISSING_MANIFEST',
      severity: 'error',
      message: 'بيان محتويات النسخة الاحتياطية (manifest) مفقود أو تالف.',
    });
  }

  if (!isPlainObject(obj.collections)) {
    report.errors.push({
      code: 'MISSING_COLLECTIONS',
      severity: 'error',
      message: 'مجموعة جداول البيانات (collections) مفقودة أو غير صالحة.',
    });
  }

  if (report.errors.length > 0) {
    throw new BackupValidationError(report.errors[0].code, report.errors[0].message, report);
  }

  const manifestObj = obj.manifest as Record<string, unknown>;
  const manifestCols = manifestObj.collections as Record<string, unknown>;
  const rawCollections = obj.collections as Record<string, unknown>;

  // Check every one of the 31 required tables exists as array + verify manifest counts & SHA-256
  const coercedCollections = {} as Record<BackupTableName, Array<Record<string, unknown>>>;
  let computedTotalRecords = 0;

  for (const tableName of BACKUP_TABLE_NAMES) {
    const rawRows = rawCollections[tableName];
    const manifestEntry = manifestCols[tableName];

    if (!Array.isArray(rawRows)) {
      report.errors.push({
        code: 'MISSING_COLLECTION',
        severity: 'error',
        table: tableName,
        message: `الجدول المطلوب "${tableName}" مفقود أو ليس مصفوفة.`,
      });
      continue;
    }

    report.tableCounts[tableName] = rawRows.length;
    computedTotalRecords += rawRows.length;

    if (!isPlainObject(manifestEntry) || typeof manifestEntry.count !== 'number' || typeof manifestEntry.sha256 !== 'string') {
      report.errors.push({
        code: 'INVALID_MANIFEST_ENTRY',
        severity: 'error',
        table: tableName,
        message: `بيان الجدول "${tableName}" داخل manifest مفقود أو غير صالح.`,
      });
      continue;
    }

    if (manifestEntry.count !== rawRows.length) {
      report.errors.push({
        code: 'MANIFEST_COUNT_MISMATCH',
        severity: 'error',
        table: tableName,
        message: `عدم تطابق عدد السجلات في الجدول "${tableName}" (المتوقع ${manifestEntry.count}، الفعلي ${rawRows.length}).`,
      });
    }

    const actualTableHash = sha256Hex(canonicalJsonStringify(rawRows));
    if (actualTableHash !== manifestEntry.sha256) {
      report.errors.push({
        code: 'MANIFEST_CHECKSUM_MISMATCH',
        severity: 'error',
        table: tableName,
        message: `تم رصد تعديل أو تلف في بيانات الجدول "${tableName}" (فشل تطابق SHA-256).`,
      });
    }
  }

  report.totalRecords = computedTotalRecords;

  if (manifestObj.totalRecords !== computedTotalRecords) {
    report.errors.push({
      code: 'MANIFEST_TOTAL_MISMATCH',
      severity: 'error',
      message: `إجمالي السجلات في manifest (${String(manifestObj.totalRecords)}) لا يطابق الفعلي (${computedTotalRecords}).`,
    });
  }

  if (report.errors.length === 0) {
    const expectedPayloadHash = computePayloadDigest(
      rawCollections as Record<BackupTableName, Array<Record<string, unknown>>>,
      manifestCols as Record<BackupTableName, BackupCollectionManifestEntry>
    );
    if (manifestObj.payloadSha256 !== expectedPayloadHash) {
      report.errors.push({
        code: 'PAYLOAD_CHECKSUM_MISMATCH',
        severity: 'error',
        message: 'فشل التحقق من بصمة التكامل الإجمالية (payloadSha256) — تم تعديل الملف أو تلفه.',
      });
    }
  }

  if (report.errors.length > 0) {
    throw new BackupValidationError(report.errors[0].code, report.errors[0].message, report);
  }

  // Row-level schema validation, prototype pollution stripping, duplicate PKs & unique constraints
  const pkSets = new Map<BackupTableName, Set<string>>();
  const uniqueTrackers = new Map<string, Set<string>>();

  for (const tableName of BACKUP_TABLE_NAMES) {
    const spec = TABLE_SPECS[tableName];
    const rows = rawCollections[tableName] as unknown[];
    const seenPks = new Set<string>();
    const coercedRows: Array<Record<string, unknown>> = [];

    for (let idx = 0; idx < rows.length; idx++) {
      const rawRow = rows[idx];
      if (!isPlainObject(rawRow)) {
        report.errors.push({
          code: 'INVALID_ROW_OBJECT',
          severity: 'error',
          table: tableName,
          message: `السجل رقم ${idx + 1} في الجدول "${tableName}" ليس كائناً صالحاً.`,
        });
        continue;
      }

      const pkField = spec.primaryKey || 'id';
      const rawId = tableName === 'store_settings' ? String(rawRow[pkField] ?? '') : String(rawRow[pkField] ?? '').trim();
      const rowLabel = rawId || `index:${idx}`;

      if (!rawId) {
        report.errors.push({
          code: 'MISSING_PRIMARY_KEY',
          severity: 'error',
          table: tableName,
          recordId: rowLabel,
          field: pkField,
          message: `المفتاح الأساسي (${pkField}) مفقود في الجدول "${tableName}" (صف ${idx + 1}).`,
        });
      } else if (seenPks.has(rawId)) {
        report.errors.push({
          code: 'DUPLICATE_PRIMARY_KEY',
          severity: 'error',
          table: tableName,
          recordId: rawId,
          field: pkField,
          message: `تكرار المفتاح الأساسي "${rawId}" في الجدول "${tableName}".`,
        });
      } else {
        seenPks.add(rawId);
      }

      const cleanRow: Record<string, unknown> = {};
      for (const colSpec of spec.columns) {
        cleanRow[colSpec.name] = validateAndCoerceColumn(
          rawRow[colSpec.name],
          colSpec,
          tableName,
          rowLabel,
          report.errors
        );
      }

      if (spec.uniqueColumns) {
        for (const uCol of spec.uniqueColumns) {
          const trackerKey = `${tableName}.${uCol}`;
          const set = uniqueTrackers.get(trackerKey) || new Set<string>();
          const uVal = String(cleanRow[uCol] ?? '').trim();
          if (!uVal) {
            report.errors.push({
              code: 'MISSING_UNIQUE_VALUE',
              severity: 'error',
              table: tableName,
              recordId: rowLabel,
              field: uCol,
              message: `الحقل الفريد "${uCol}" فارغ في الجدول "${tableName}" (سجل ${rowLabel}).`,
            });
          } else if (set.has(uVal)) {
            report.errors.push({
              code: 'DUPLICATE_UNIQUE_VALUE',
              severity: 'error',
              table: tableName,
              recordId: rowLabel,
              field: uCol,
              message: `تكرار القيمة الفريدة "${uVal}" في الحقل "${uCol}" بالجدول "${tableName}".`,
            });
          } else {
            set.add(uVal);
            uniqueTrackers.set(trackerKey, set);
          }
        }
      }

      coercedRows.push(cleanRow);
    }

    pkSets.set(tableName, seenPks);
    coercedCollections[tableName] = coercedRows;
  }

  // Domain & Singleton invariants
  if (coercedCollections.store_settings.length !== 1 || coercedCollections.store_settings[0]?.id !== 1) {
    report.errors.push({
      code: 'INVALID_STORE_SETTINGS_SINGLETON',
      severity: 'error',
      table: 'store_settings',
      message: 'جدول store_settings يجب أن يحتوي على سجل واحد فقط بمعرف id = 1.',
    });
  }

  const validRoles = new Set(['owner', 'manager', 'cashier']);
  let activeOwnerCount = 0;
  for (const staff of coercedCollections.staff_users) {
    if (!validRoles.has(String(staff.role))) {
      report.errors.push({
        code: 'INVALID_STAFF_ROLE',
        severity: 'error',
        table: 'staff_users',
        recordId: String(staff.id),
        field: 'role',
        message: `دور الموظف "${String(staff.role)}" غير صالح للمستخدم "${String(staff.id)}".`,
      });
    }
    if (!String(staff.pin_hash || '').includes(':')) {
      report.errors.push({
        code: 'INVALID_PIN_HASH',
        severity: 'error',
        table: 'staff_users',
        recordId: String(staff.id),
        field: 'pin_hash',
        message: `بصمة الرمز السري (pin_hash) غير صالحة للمستخدم "${String(staff.id)}".`,
      });
    }
    if (staff.role === 'owner' && Number(staff.active) === 1) {
      activeOwnerCount += 1;
    }
  }
  if (activeOwnerCount < 1) {
    report.errors.push({
      code: 'NO_ACTIVE_OWNER',
      severity: 'error',
      table: 'staff_users',
      message: 'يجب أن تحتوي النسخة الاحتياطية على حساب مالك نشط واحد على الأقل (role = owner, active = 1).',
    });
  }

  let activeEquityShareSum = 0;
  for (const partner of coercedCollections.equity_partners) {
    const share = Number(partner.profit_share_percent || 0);
    if (share < 0 || share > 100) {
      report.errors.push({
        code: 'INVALID_EQUITY_SHARE',
        severity: 'error',
        table: 'equity_partners',
        recordId: String(partner.id),
        field: 'profit_share_percent',
        message: `نسبة أرباح الشريك "${String(partner.id)}" خارج النطاق [0..100].`,
      });
    }
    if (Number(partner.active) === 1) {
      activeEquityShareSum += share;
    }
  }
  if (activeEquityShareSum > 100.001) {
    report.errors.push({
      code: 'EQUITY_SHARE_EXCEEDS_100',
      severity: 'error',
      table: 'equity_partners',
      message: `مجموع نسب أرباح الشركاء النشطين (${activeEquityShareSum.toFixed(2)}%) يتجاوز 100%.`,
    });
  }

  // Relationship validation across all 31 tables (mandatory, optional, historical, polymorphic)
  const customerIds = pkSets.get('customers') || new Set<string>();
  const supplierIds = pkSets.get('suppliers') || new Set<string>();
  const staffIds = pkSets.get('staff_users') || new Set<string>();
  const systemActorTokens = new Set(['system', 'admin-pin', 'override-pin', 'unknown']);

  for (const tableName of BACKUP_TABLE_NAMES) {
    const rels = TABLE_SPECS[tableName].relationships;
    if (!rels || rels.length === 0) continue;

    const pkField = TABLE_SPECS[tableName].primaryKey || 'id';
    for (const row of coercedCollections[tableName]) {
      const rowId = String(row[pkField]);
      for (const rel of rels) {
        const rawRef = row[rel.column];
        if (rawRef === null || rawRef === undefined || rawRef === '') {
          if (!rel.nullable) {
            report.errors.push({
              code: 'MISSING_MANDATORY_REFERENCE',
              severity: 'error',
              table: tableName,
              recordId: rowId,
              field: rel.column,
              message: `المرجع الإلزامي "${rel.column}" فارغ في الجدول "${tableName}" (سجل ${rowId}).`,
            });
          }
          continue;
        }
        const refVal = String(rawRef);

        if (rel.targetTable === 'customers|suppliers') {
          if (!customerIds.has(refVal) && !supplierIds.has(refVal)) {
            report.warnings.push({
              code: 'HISTORICAL_POLYMORPHIC_REF_MISSING',
              severity: 'warning',
              table: tableName,
              recordId: rowId,
              field: rel.column,
              message: `المرجع التاريخي المتعدد (${rel.column}="${refVal}") في "${tableName}" لم يعد موجوداً في العملاء أو الموردين.`,
            });
          }
          continue;
        }

        if (rel.targetTable === 'staff_users|system') {
          if (!systemActorTokens.has(refVal) && !staffIds.has(refVal)) {
            report.warnings.push({
              code: 'HISTORICAL_ACTOR_REF_MISSING',
              severity: 'warning',
              table: tableName,
              recordId: rowId,
              field: rel.column,
              message: `معرف المنفذ التاريخي "${refVal}" في سجل التدقيق (${rowId}) غير موجود حالياً في staff_users.`,
            });
          }
          continue;
        }

        const targetSet = pkSets.get(rel.targetTable) || new Set<string>();
        if (!targetSet.has(refVal)) {
          if (rel.classification === 'mandatory') {
            report.errors.push({
              code: 'ORPHAN_MANDATORY_REFERENCE',
              severity: 'error',
              table: tableName,
              recordId: rowId,
              field: rel.column,
              message: `مرجع يتيم مرفوض: السجل "${rowId}" في "${tableName}" يشير إلى "${rel.targetTable}.${refVal}" غير الموجود.`,
            });
          } else {
            report.warnings.push({
              code:
                rel.classification === 'historical'
                  ? 'HISTORICAL_REFERENCE_MISSING'
                  : 'OPTIONAL_REFERENCE_MISSING',
              severity: 'warning',
              table: tableName,
              recordId: rowId,
              field: rel.column,
              message: `مرجع ${rel.classification === 'historical' ? 'تاريخي' : 'اختياري'} غير موجود (${tableName}.${rel.column} -> ${rel.targetTable}.${refVal}).`,
            });
          }
        }
      }
    }
  }

  // Invoice hash chain verification + cross-machine installSalt handling
  const sortedInvoices = [...coercedCollections.invoices].sort((a, b) => {
    const ca = String(a.created_at);
    const cb = String(b.created_at);
    if (ca !== cb) return ca.localeCompare(cb);
    return String(a.id).localeCompare(String(b.id));
  });
  coercedCollections.invoices = sortedInvoices;

  let expectedPrev = GENESIS_HASH;
  let linksIntact = true;
  let localHmacMatchedAll = true;
  const hex64 = /^[a-f0-9]{64}$/i;

  for (const inv of sortedInvoices) {
    const invId = String(inv.id);
    const prevHash = String(inv.prev_hash);
    const rowHash = String(inv.row_hash);

    if (!hex64.test(prevHash) || !hex64.test(rowHash) || prevHash !== expectedPrev) {
      linksIntact = false;
      report.errors.push({
        code: 'BROKEN_INVOICE_CHAIN',
        severity: 'error',
        table: 'invoices',
        recordId: invId,
        field: 'prev_hash',
        message: `انكسار تسلسل سلسلة التكامل (Hash Chain) عند الفاتورة "${String(inv.invoice_number)}" (${invId}).`,
      });
      break;
    }

    const expectedLocalRowHash = computeInvoiceChainHash({
      id: invId,
      invoiceNumber: String(inv.invoice_number),
      createdAt: String(inv.created_at),
      grandTotal: Number(inv.grand_total),
      totalCostAtSale: Number(inv.total_cost_at_sale),
      totalProfit: Number(inv.total_profit),
      status: String(inv.status),
      prevHash,
    });
    if (rowHash !== expectedLocalRowHash) {
      localHmacMatchedAll = false;
    }
    expectedPrev = rowHash;
  }

  const backupMeta = isPlainObject(obj.metadata) ? obj.metadata : {};
  const chainEvidence: ChainVerificationEvidence = {
    invoiceCount: sortedInvoices.length,
    originalFirstPrevHash: sortedInvoices[0] ? String(sortedInvoices[0].prev_hash) : GENESIS_HASH,
    originalLastRowHash: sortedInvoices.length > 0 ? expectedPrev : GENESIS_HASH,
    originalChainLinksIntact: linksIntact,
    localHmacVerified: linksIntact && localHmacMatchedAll,
    crossMachineDetected: linksIntact && !localHmacMatchedAll && sortedInvoices.length > 0,
    recomputeRequested: Boolean(options.recomputeLedgerChainOnCrossMachine),
    resealed: false,
    exportMachineFingerprintHint:
      typeof backupMeta.machineFingerprintHint === 'string'
        ? backupMeta.machineFingerprintHint
        : undefined,
    targetMachineFingerprint: getMachineFingerprint(),
  };

  let resealedInvoices: Array<{ id: string; prevHash: string; rowHash: string }> | null = null;

  if (chainEvidence.crossMachineDetected) {
    if (!options.recomputeLedgerChainOnCrossMachine) {
      report.errors.push({
        code: 'CROSS_MACHINE_CHAIN_CONFIRMATION_REQUIRED',
        severity: 'error',
        table: 'invoices',
        message:
          'روابط سلسلة الفواتير الأصلية سليمة هيكلياً ولكنها موقعة بمفتاح تثبيت (installSalt) لجهاز آخر. يتطلب الاستيراد تأكيداً صريحاً من المالك لإعادة ختم السلسلة بمفتاح هذا الجهاز مع الحفاظ الكامل على القيم المالية.',
      });
    } else {
      resealedInvoices = [];
      let prev = GENESIS_HASH;
      for (const inv of sortedInvoices) {
        const nextHash = computeInvoiceChainHash({
          id: String(inv.id),
          invoiceNumber: String(inv.invoice_number),
          createdAt: String(inv.created_at),
          grandTotal: Number(inv.grand_total),
          totalCostAtSale: Number(inv.total_cost_at_sale),
          totalProfit: Number(inv.total_profit),
          status: String(inv.status),
          prevHash: prev,
        });
        resealedInvoices.push({ id: String(inv.id), prevHash: prev, rowHash: nextHash });
        prev = nextHash;
      }
      chainEvidence.resealed = true;
      chainEvidence.recomputedLastRowHash = prev;
      report.warnings.push({
        code: 'CROSS_MACHINE_CHAIN_RESEALED',
        severity: 'warning',
        table: 'invoices',
        message: `تمت إعادة ختم ${sortedInvoices.length} فاتورة بمفتاح هذا الجهاز مع حفظ الأدلة الأصلية وتثبيت كافة القيم المالية دون تعديل.`,
      });
    }
  }

  report.chainEvidence = chainEvidence;

  if (report.errors.length > 0) {
    throw new BackupValidationError(report.errors[0].code, report.errors[0].message, report);
  }

  report.valid = true;
  return {
    report,
    payload: obj as unknown as BackupV2Payload,
    coercedCollections,
    resealedInvoices,
  };
}

function getOptionalArchiveEncryptionPassword(): string | undefined {
  const raw = process.env.TAJIRPRO_INTERNAL_ARCHIVE_PASSWORD;
  if (typeof raw === 'string' && raw.length >= 8) {
    return raw;
  }
  return undefined;
}

function verifyWrittenSafetyArchiveContent(
  resolvedPath: string,
  expectedByteLength: number,
  archivePassword?: string
): void {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(resolvedPath);
  } catch (err) {
    throw new BackupArchiveError(
      'PRE_RESTORE_ARCHIVE_VERIFICATION_FAILED',
      `فشل التحقق من وجود ملف الأرشيف الاحتياطي قبل الاستعادة: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (!stat.isFile() || stat.size <= 0 || stat.size !== expectedByteLength) {
    throw new BackupArchiveError(
      'PRE_RESTORE_ARCHIVE_VERIFICATION_FAILED',
      `فشل التحقق من سلامة حجم ملف الأرشيف الاحتياطي المسبق (المتوقع ${expectedByteLength} بايت، الفعلي ${stat.size} بايت).`
    );
  }

  let rawText: string;
  try {
    rawText = fs.readFileSync(resolvedPath, 'utf8');
  } catch (err) {
    throw new BackupArchiveError(
      'PRE_RESTORE_ARCHIVE_VERIFICATION_FAILED',
      `تعذر قراءة ملف الأرشيف الاحتياطي المسبق للتحقق منه: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(rawText);
  } catch {
    throw new BackupArchiveError(
      'PRE_RESTORE_ARCHIVE_VERIFICATION_FAILED',
      'ملف الأرشيف الاحتياطي المسبق المكتوب على القرص تالف (صيغة JSON غير صالحة).'
    );
  }

  if (!isPlainObject(parsedUnknown)) {
    throw new BackupArchiveError(
      'PRE_RESTORE_ARCHIVE_VERIFICATION_FAILED',
      'بنية ملف الأرشيف الاحتياطي المسبق غير صالحة.'
    );
  }

  let payloadObj: unknown = parsedUnknown;
  if (parsedUnknown.encrypted === true || parsedUnknown.cipher === 'aes-256-gcm') {
    if (!archivePassword) {
      throw new BackupArchiveError(
        'PRE_RESTORE_ARCHIVE_VERIFICATION_FAILED',
        'ملف الأرشيف الاحتياطي المسبق مشفر دون كلمة مرور فك تشفير متاحة للتحقق.'
      );
    }
    try {
      payloadObj = decryptBackupEnvelope(parsedUnknown, archivePassword);
    } catch (err) {
      throw new BackupArchiveError(
        'PRE_RESTORE_ARCHIVE_VERIFICATION_FAILED',
        `فشل فك تشفير الأرشيف الاحتياطي المسبق أثناء التحقق: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  if (!isPlainObject(payloadObj)) {
    throw new BackupArchiveError(
      'PRE_RESTORE_ARCHIVE_VERIFICATION_FAILED',
      'بيانات الأرشيف الاحتياطي المسبق غير صالحة.'
    );
  }

  if (payloadObj.appId !== BACKUP_APP_ID || payloadObj.formatVersion !== BACKUP_FORMAT_VERSION) {
    throw new BackupArchiveError(
      'PRE_RESTORE_ARCHIVE_VERIFICATION_FAILED',
      'إصدار أو هوية ملف الأرشيف الاحتياطي المسبق غير صالحة.'
    );
  }

  const collectionsRaw = payloadObj.collections;
  const manifestRaw = payloadObj.manifest;
  if (!isPlainObject(collectionsRaw) || !isPlainObject(manifestRaw) || !isPlainObject(manifestRaw.collections)) {
    throw new BackupArchiveError(
      'PRE_RESTORE_ARCHIVE_VERIFICATION_FAILED',
      'بيانات الجداول أو الفهرس مفقودة في ملف الأرشيف الاحتياطي المسبق.'
    );
  }

  const collectionsMap = {} as Record<BackupTableName, Array<Record<string, unknown>>>;
  const manifestMap = {} as Record<BackupTableName, BackupCollectionManifestEntry>;
  for (const tableName of BACKUP_TABLE_NAMES) {
    const rows = collectionsRaw[tableName];
    const mEntry = manifestRaw.collections[tableName];
    if (!Array.isArray(rows) || !isPlainObject(mEntry) || Number(mEntry.count) !== rows.length) {
      throw new BackupArchiveError(
        'PRE_RESTORE_ARCHIVE_VERIFICATION_FAILED',
        `تطابق سجلات الجدول "${tableName}" مفقود في الأرشيف الاحتياطي المسبق.`
      );
    }
    collectionsMap[tableName] = rows as Array<Record<string, unknown>>;
    manifestMap[tableName] = {
      count: Number(mEntry.count),
      sha256: String(mEntry.sha256 || ''),
    };
  }

  const expectedDigest = computePayloadDigest(collectionsMap, manifestMap);
  if (String(manifestRaw.payloadSha256 || '') !== expectedDigest) {
    throw new BackupArchiveError(
      'PRE_RESTORE_ARCHIVE_VERIFICATION_FAILED',
      'بصمة التحقق (SHA-256) لملف الأرشيف الاحتياطي المسبق لا تطابق المحتوى.'
    );
  }
}

function writeAndVerifyMandatorySafetyArchiveSync(
  preSnap: BackupV2Payload,
  options: RestoreBackupOptions,
  now: string
): ArchiveWriteResult {
  const archivePassword = getOptionalArchiveEncryptionPassword();
  const archiveDoc = archivePassword
    ? encryptBackupPayload(preSnap, archivePassword)
    : preSnap;

  const stamp = now.replace(/[:.]/g, '-').slice(0, 19);
  const candidateName = `tajirpro-pre-restore-${stamp}-${crypto.randomBytes(4).toString('hex')}.json`;

  let writeResult: { resolvedPath: string; archivesDir: string; byteLength: number };
  try {
    writeResult = writeAtomicProtectedArchiveFile(options.backupBaseDir, candidateName, archiveDoc);
  } catch (err) {
    if (err instanceof BackupArchiveError) throw err;
    throw new BackupArchiveError(
      'PRE_RESTORE_ARCHIVE_FAILED',
      `تعذر إنشاء ملف الأرشيف الاحتياطي الإلزامي قبل الاستعادة: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (options._testAfterArchiveWrite) {
    options._testAfterArchiveWrite(writeResult.resolvedPath);
  }

  verifyWrittenSafetyArchiveContent(
    writeResult.resolvedPath,
    writeResult.byteLength,
    archivePassword
  );

  return {
    archiveFileName: candidateName,
    resolvedPath: writeResult.resolvedPath,
    encryptedAtRest: Boolean(archivePassword),
    byteLength: writeResult.byteLength,
  };
}

async function writeAndVerifyMandatorySafetyArchiveAsync(
  preSnap: BackupV2Payload,
  options: RestoreBackupOptions,
  now: string
): Promise<ArchiveWriteResult> {
  const archivePassword = getOptionalArchiveEncryptionPassword();
  const archiveDoc = archivePassword
    ? await encryptBackupPayloadAsync(preSnap, archivePassword)
    : preSnap;

  const stamp = now.replace(/[:.]/g, '-').slice(0, 19);
  const candidateName = `tajirpro-pre-restore-${stamp}-${crypto.randomBytes(4).toString('hex')}.json`;

  let writeResult: { resolvedPath: string; archivesDir: string; byteLength: number };
  try {
    writeResult = writeAtomicProtectedArchiveFile(options.backupBaseDir, candidateName, archiveDoc);
  } catch (err) {
    if (err instanceof BackupArchiveError) throw err;
    throw new BackupArchiveError(
      'PRE_RESTORE_ARCHIVE_FAILED',
      `تعذر إنشاء ملف الأرشيف الاحتياطي الإلزامي قبل الاستعادة: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (options._testAfterArchiveWrite) {
    options._testAfterArchiveWrite(writeResult.resolvedPath);
  }

  verifyWrittenSafetyArchiveContent(
    writeResult.resolvedPath,
    writeResult.byteLength,
    archivePassword
  );

  return {
    archiveFileName: candidateName,
    resolvedPath: writeResult.resolvedPath,
    encryptedAtRest: Boolean(archivePassword),
    byteLength: writeResult.byteLength,
  };
}

interface AtomicRestoreDeps {
  onBeforeWriteArchive: () => BackupV2Payload;
  onAfterCommit: () => void;
  logFailureInDb: (input: {
    actorUserId: string;
    actorName: string;
    action: string;
    category: 'security' | 'data';
    target: string;
    details: string;
  }) => void;
}

function handleValidationFailure(
  err: unknown,
  options: RestoreBackupOptions,
  deps: AtomicRestoreDeps,
  actorUserId: string,
  actorName: string,
  now: string,
  restoreOperationId: string
): never {
  const code = err instanceof BackupValidationError ? err.code : 'VALIDATION_ERROR';
  const message = err instanceof Error ? err.message : 'فشل التحقق من النسخة الاحتياطية.';
  const report = err instanceof BackupValidationError ? err.report : emptyReport();
  const auditWrite = appendDurableRestoreAudit(options.backupBaseDir, {
    timestamp: now,
    restoreOperationId,
    outcome: 'rejected',
    actorUserId,
    actorName,
    formatVersion: report.formatVersion,
    encrypted: report.encrypted,
    totalRecords: report.totalRecords,
    chainEvidence: report.chainEvidence,
    code,
    details: message,
  });
  deps.logFailureInDb({
    actorUserId,
    actorName,
    action: `رفض استعادة نسخة احتياطية (${code})`,
    category: 'security',
    target: 'database',
    details: auditWrite.ok
      ? message
      : `${message} [تحذير تدقيق خارجي: ${auditWrite.errorMessage || 'فشل الحفظ'}]`,
  });
  throw err;
}

function handleArchiveFailure(
  err: unknown,
  prepared: ReturnType<typeof validatePreparedObject>,
  options: RestoreBackupOptions,
  deps: AtomicRestoreDeps,
  actorUserId: string,
  actorName: string,
  now: string,
  restoreOperationId: string
): never {
  const archiveErr =
    err instanceof BackupArchiveError
      ? err
      : new BackupArchiveError(
          'PRE_RESTORE_ARCHIVE_FAILED',
          `تعذر إنشاء نسخة الأمان الإلزامية قبل الاستعادة: ${err instanceof Error ? err.message : String(err)}`
        );
  const auditWrite = appendDurableRestoreAudit(options.backupBaseDir, {
    timestamp: now,
    restoreOperationId,
    outcome: 'rejected',
    actorUserId,
    actorName,
    formatVersion: prepared.report.formatVersion,
    encrypted: prepared.report.encrypted,
    totalRecords: prepared.report.totalRecords,
    preRestoreArchiveFile: null,
    chainEvidence: prepared.report.chainEvidence,
    code: archiveErr.code,
    details: archiveErr.message,
  });
  deps.logFailureInDb({
    actorUserId,
    actorName,
    action: `رفض الاستعادة لتعذر إنشاء أو توثيق نسخة الأمان المسبقة (${archiveErr.code})`,
    category: 'security',
    target: 'database',
    details: auditWrite.ok
      ? archiveErr.message
      : `${archiveErr.message} [تحذير تدقيق خارجي: ${auditWrite.errorMessage || 'فشل الحفظ'}]`,
  });
  throw archiveErr;
}

function commitValidatedRestore(
  db: Database.Database,
  prepared: ReturnType<typeof validatePreparedObject>,
  archiveResult: ArchiveWriteResult,
  options: RestoreBackupOptions,
  deps: AtomicRestoreDeps,
  actorUserId: string,
  actorName: string,
  now: string,
  restoreOperationId: string
): RestoreBackupResult {
  const { report, payload, coercedCollections, resealedInvoices } = prepared;
  const preRestoreArchiveFile = archiveResult.archiveFileName;

  const tx = db.transaction(() => {
    // Preserve host-specific license & MySQL connection settings; rotate auth_secret
    const existingSettings = db
      .prepare('SELECT license_key, mysql_config_json FROM store_settings WHERE id = 1')
      .get() as { license_key?: string; mysql_config_json?: string } | undefined;

    const preservedLicenseKey = existingSettings?.license_key || '';
    const preservedMysqlConfig = existingSettings?.mysql_config_json || '{}';
    const rotatedAuthSecret = crypto.randomBytes(32).toString('hex');

    // Compute strictly greater monotonic token_version across old DB and backup so ALL sessions invalidate
    const maxOldTvRow = db
      .prepare('SELECT COALESCE(MAX(token_version), 0) AS max_tv FROM staff_users')
      .get() as { max_tv: number };
    const maxBackupTv = coercedCollections.staff_users.reduce(
      (max, u) => Math.max(max, Number(u.token_version || 1)),
      0
    );
    const baseBumpedTokenVersion = Math.max(Number(maxOldTvRow?.max_tv || 0), maxBackupTv) + 1;

    // Delete all 31 tables in reverse dependency order
    for (const tableName of REVERSE_DELETE_ORDER) {
      db.prepare(`DELETE FROM ${tableName}`).run();
    }

    // Re-insert all 31 tables in topological dependency order
    const resealMap = resealedInvoices
      ? new Map(resealedInvoices.map((r) => [r.id, r]))
      : null;

    for (const tableName of BACKUP_TABLE_NAMES) {
      const spec = TABLE_SPECS[tableName];
      const rows = coercedCollections[tableName];
      if (rows.length === 0) continue;

      if (tableName === 'store_settings') {
        const s = rows[0];
        const allCols = [
          ...spec.columns.map((c) => c.name),
          'license_key',
          'mysql_config_json',
          'auth_secret',
        ];
        const placeholders = allCols.map(() => '?').join(', ');
        const stmt = db.prepare(
          `INSERT INTO store_settings (${allCols.join(', ')}) VALUES (${placeholders})`
        );
        const vals = spec.columns.map((c) =>
          c.name === 'skip_demo_seed' ? 1 : s[c.name]
        );
        vals.push(preservedLicenseKey, preservedMysqlConfig, rotatedAuthSecret);
        stmt.run(...vals);
        continue;
      }

      const colNames = spec.columns.map((c) => c.name);
      const placeholders = colNames.map(() => '?').join(', ');
      const insertStmt = db.prepare(
        `INSERT INTO ${tableName} (${colNames.join(', ')}) VALUES (${placeholders})`
      );

      for (const row of rows) {
        const vals = colNames.map((colName) => {
          if (tableName === 'staff_users' && colName === 'token_version') {
            return Math.max(baseBumpedTokenVersion, Number(row.token_version || 1) + 1);
          }
          if (tableName === 'invoices' && resealMap) {
            const resealed = resealMap.get(String(row.id));
            if (resealed) {
              if (colName === 'prev_hash') return resealed.prevHash;
              if (colName === 'row_hash') return resealed.rowHash;
            }
          }
          return row[colName];
        });
        insertStmt.run(...vals);
      }
    }

    // Injected test fault hook (for atomic rollback verification tests)
    if (options._testFailBeforeCommit) {
      options._testFailBeforeCommit();
    }

    // Verify SQLite foreign key constraints inside the transaction before commit
    const fkViolations = db.pragma('foreign_key_check') as Array<Record<string, unknown>>;
    if (fkViolations.length > 0) {
      throw new Error(
        `فشل التحقق من العلاقات المرجعية (foreign_key_check): ${JSON.stringify(fkViolations[0])}`
      );
    }

    // Append restore audit entry (and cross-machine re-seal evidence if applicable) to restored security_audit_logs
    const insAudit = db.prepare(
      `INSERT INTO security_audit_logs (id, timestamp, actor_user_id, actor_name, action, category, target, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );

    if (report.chainEvidence?.resealed) {
      insAudit.run(
        `aud-reseal-${crypto.randomBytes(4).toString('hex')}`,
        now,
        actorUserId,
        actorName,
        'إعادة ختم سلسلة تكامل الفواتير (Hash Chain) عند الاستعادة عبر جهاز مختلف',
        'security',
        'invoices',
        JSON.stringify({
          restoreOperationId,
          invoiceCount: report.chainEvidence.invoiceCount,
          originalFirstPrevHash: report.chainEvidence.originalFirstPrevHash,
          originalLastRowHash: report.chainEvidence.originalLastRowHash,
          originalChainLinksIntact: report.chainEvidence.originalChainLinksIntact,
          exportMachineFingerprintHint: report.chainEvidence.exportMachineFingerprintHint,
          targetMachineFingerprint: report.chainEvidence.targetMachineFingerprint,
          recomputedLastRowHash: report.chainEvidence.recomputedLastRowHash,
        })
      );
    }

    insAudit.run(
      `aud-restore-${crypto.randomBytes(4).toString('hex')}`,
      now,
      actorUserId,
      actorName,
      'استعادة كاملة لقاعدة البيانات من نسخة احتياطية v2',
      'data',
      preRestoreArchiveFile,
      JSON.stringify({
        restoreOperationId,
        formatVersion: payload.formatVersion,
        schemaVersion: payload.schemaVersion,
        encrypted: report.encrypted,
        totalRecords: report.totalRecords,
        preRestoreArchiveFile,
        archiveEncryptedAtRest: archiveResult.encryptedAtRest,
        crossMachineResealed: Boolean(report.chainEvidence?.resealed),
      })
    );
  });

  try {
    tx.immediate();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'فشلت عملية الاستعادة الذرية وتم التراجع عن كافة التغييرات.';
    const rollbackAudit = appendDurableRestoreAudit(options.backupBaseDir, {
      timestamp: now,
      restoreOperationId,
      outcome: 'rolled_back',
      actorUserId,
      actorName,
      formatVersion: report.formatVersion,
      encrypted: report.encrypted,
      totalRecords: report.totalRecords,
      preRestoreArchiveFile,
      chainEvidence: report.chainEvidence,
      code: 'ATOMIC_RESTORE_ROLLED_BACK',
      details: msg,
    });
    deps.logFailureInDb({
      actorUserId,
      actorName,
      action: 'فشل استعادة نسخة احتياطية وتراجع ذري كامل (Rollback)',
      category: 'security',
      target: preRestoreArchiveFile,
      details: rollbackAudit.ok
        ? msg
        : `${msg} [تحذير تدقيق خارجي: ${rollbackAudit.errorMessage || 'فشل الحفظ'}]`,
    });
    throw err;
  }

  deps.onAfterCommit();

  const postCommitAudit = appendDurableRestoreAudit(options.backupBaseDir, {
    timestamp: now,
    restoreOperationId,
    outcome: 'success',
    actorUserId,
    actorName,
    formatVersion: payload.formatVersion,
    encrypted: report.encrypted,
    totalRecords: report.totalRecords,
    preRestoreArchiveFile,
    crossMachineResealed: Boolean(report.chainEvidence?.resealed),
    chainEvidence: report.chainEvidence,
    details: 'Full atomic SQLite restore completed and all existing sessions invalidated.',
  });

  const warnings: BackupValidationIssue[] = [...report.warnings];
  if (!postCommitAudit.ok) {
    const warnMsg = `تمت استعادة قاعدة البيانات والالتزام بالتغييرات بنجاح، ولكن تعذر حفظ سجل التدقيق الخارجي (restore-audit.jsonl): ${postCommitAudit.errorMessage || 'خطأ في الكتابة على القرص'}`;
    warnings.push({
      code: 'EXTERNAL_AUDIT_APPEND_FAILED',
      severity: 'warning',
      message: warnMsg,
    });
    // Record external audit persistence failure in DB without altering or duplicating the committed restore record
    deps.logFailureInDb({
      actorUserId,
      actorName,
      action: 'تحذير: تعذر حفظ سجل التدقيق الخارجي بعد نجاح استعادة قاعدة البيانات',
      category: 'security',
      target: 'restore-audit.jsonl',
      details: JSON.stringify({
        restoreOperationId,
        preRestoreArchiveFile,
        errorMessage: postCommitAudit.errorMessage || 'Unknown disk write error',
      }),
    });
  }

  const tableCounts = {} as Record<BackupTableName, number>;
  for (const t of BACKUP_TABLE_NAMES) {
    tableCounts[t] = coercedCollections[t].length;
  }

  return {
    ok: true,
    requiresFreshLogin: true,
    restoreOperationId,
    formatVersion: payload.formatVersion,
    schemaVersion: payload.schemaVersion,
    encrypted: report.encrypted,
    totalRecords: report.totalRecords,
    tableCounts,
    restoredCounts: {
      products: tableCounts.products,
      customers: tableCounts.customers,
      suppliers: tableCounts.suppliers,
      expenses: tableCounts.store_expenses,
      invoices: tableCounts.invoices,
      purchases: tableCounts.purchase_orders,
      treasuries: tableCounts.treasuries,
      staffUsers: tableCounts.staff_users,
      totalRecords: report.totalRecords,
    },
    preRestoreArchiveFile,
    archiveEncryptedAtRest: archiveResult.encryptedAtRest,
    externalAuditStatus: postCommitAudit.ok ? 'persisted' : 'failed',
    externalAuditPersisted: postCommitAudit.ok,
    ...(postCommitAudit.ok ? {} : { externalAuditError: postCommitAudit.errorMessage }),
    crossMachineResealed: Boolean(report.chainEvidence?.resealed),
    chainEvidence: report.chainEvidence!,
    warnings,
  };
}

export function executeAtomicFullRestore(
  db: Database.Database,
  rawInput: unknown,
  options: RestoreBackupOptions,
  deps: AtomicRestoreDeps
): RestoreBackupResult {
  const actorUserId = options.actorUserId || 'system';
  const actorName = options.actorName || 'مالك المحل';
  const now = new Date().toISOString();
  const restoreOperationId = `rst-${crypto.randomBytes(8).toString('hex')}`;

  let prepared: ReturnType<typeof validatePreparedObject>;
  try {
    prepared = validateAndPrepareBackup(rawInput, {
      password: options.password,
      recomputeLedgerChainOnCrossMachine: options.recomputeLedgerChainOnCrossMachine,
    });
  } catch (err) {
    handleValidationFailure(err, options, deps, actorUserId, actorName, now, restoreOperationId);
  }

  let archiveResult: ArchiveWriteResult;
  try {
    const preSnap = deps.onBeforeWriteArchive();
    archiveResult = writeAndVerifyMandatorySafetyArchiveSync(preSnap, options, now);
  } catch (err) {
    handleArchiveFailure(err, prepared, options, deps, actorUserId, actorName, now, restoreOperationId);
  }

  return commitValidatedRestore(
    db,
    prepared,
    archiveResult,
    options,
    deps,
    actorUserId,
    actorName,
    now,
    restoreOperationId
  );
}

export async function executeAtomicFullRestoreAsync(
  db: Database.Database,
  rawInput: unknown,
  options: RestoreBackupOptions,
  deps: AtomicRestoreDeps
): Promise<RestoreBackupResult> {
  const actorUserId = options.actorUserId || 'system';
  const actorName = options.actorName || 'مالك المحل';
  const now = new Date().toISOString();
  const restoreOperationId = `rst-${crypto.randomBytes(8).toString('hex')}`;

  let prepared: ReturnType<typeof validatePreparedObject>;
  try {
    prepared = await validateAndPrepareBackupAsync(rawInput, {
      password: options.password,
      recomputeLedgerChainOnCrossMachine: options.recomputeLedgerChainOnCrossMachine,
    });
  } catch (err) {
    handleValidationFailure(err, options, deps, actorUserId, actorName, now, restoreOperationId);
  }

  let archiveResult: ArchiveWriteResult;
  try {
    const preSnap = deps.onBeforeWriteArchive();
    archiveResult = await writeAndVerifyMandatorySafetyArchiveAsync(preSnap, options, now);
  } catch (err) {
    handleArchiveFailure(err, prepared, options, deps, actorUserId, actorName, now, restoreOperationId);
  }

  return commitValidatedRestore(
    db,
    prepared,
    archiveResult,
    options,
    deps,
    actorUserId,
    actorName,
    now,
    restoreOperationId
  );
}
