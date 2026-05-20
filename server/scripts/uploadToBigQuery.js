// ═══════════════════════════════════════════════════
// UPLOAD CSVs → GCP BigQuery
// Reads all archive-7 CSVs and loads them into a BigQuery dataset
// Uses the service account JSON for authentication
// ═══════════════════════════════════════════════════

import 'dotenv/config';
import { BigQuery } from '@google-cloud/bigquery';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PROJECT_ID = process.env.GCP_PROJECT_ID;
const DATASET = process.env.BQ_DATASET || 'blinkit';
const CREDENTIALS = process.env.GOOGLE_APPLICATION_CREDENTIALS;
const CSV_DIR = process.env.CSV_DIR || '/Users/rajenderrao/Downloads/archive-7';

if (!PROJECT_ID || !CREDENTIALS) {
  console.error('❌  Set GCP_PROJECT_ID and GOOGLE_APPLICATION_CREDENTIALS in server/.env');
  process.exit(1);
}

const bq = new BigQuery({ projectId: PROJECT_ID, keyFilename: CREDENTIALS });

// ── Table definitions ─────────────────────────────
// Maps CSV filename (without extension) → BigQuery table name + schema
const tables = [
  {
    file: 'blinkit_orders',
    table: 'orders',
    schema: [
      { name: 'order_id', type: 'INTEGER' },
      { name: 'customer_id', type: 'INTEGER' },
      { name: 'order_date', type: 'TIMESTAMP' },
      { name: 'promised_delivery_time', type: 'TIMESTAMP' },
      { name: 'actual_delivery_time', type: 'TIMESTAMP' },
      { name: 'delivery_status', type: 'STRING' },
      { name: 'order_total', type: 'FLOAT' },
      { name: 'payment_method', type: 'STRING' },
      { name: 'delivery_partner_id', type: 'INTEGER' },
      { name: 'store_id', type: 'INTEGER' },
    ],
  },
  {
    file: 'blinkit_products',
    table: 'products',
    schema: [
      { name: 'product_id', type: 'INTEGER' },
      { name: 'product_name', type: 'STRING' },
      { name: 'category', type: 'STRING' },
      { name: 'brand', type: 'STRING' },
      { name: 'price', type: 'FLOAT' },
      { name: 'mrp', type: 'FLOAT' },
      { name: 'margin_percentage', type: 'FLOAT' },
      { name: 'shelf_life_days', type: 'INTEGER' },
      { name: 'min_stock_level', type: 'INTEGER' },
      { name: 'max_stock_level', type: 'INTEGER' },
    ],
  },
  {
    file: 'blinkit_customers',
    table: 'customers',
    schema: [
      { name: 'customer_id', type: 'INTEGER' },
      { name: 'customer_name', type: 'STRING' },
      { name: 'email', type: 'STRING' },
      { name: 'phone', type: 'STRING' },
      { name: 'address', type: 'STRING' },
      { name: 'area', type: 'STRING' },
      { name: 'pincode', type: 'STRING' },
      { name: 'registration_date', type: 'DATE' },
      { name: 'customer_segment', type: 'STRING' },
      { name: 'total_orders', type: 'INTEGER' },
      { name: 'avg_order_value', type: 'FLOAT' },
    ],
  },
  {
    file: 'blinkit_order_items',
    table: 'order_items',
    schema: [
      { name: 'order_id', type: 'INTEGER' },
      { name: 'product_id', type: 'INTEGER' },
      { name: 'quantity', type: 'INTEGER' },
      { name: 'unit_price', type: 'FLOAT' },
    ],
  },
  {
    file: 'blinkit_delivery_performance',
    table: 'delivery_performance',
    schema: [
      { name: 'order_id', type: 'INTEGER' },
      { name: 'delivery_partner_id', type: 'INTEGER' },
      { name: 'promised_time', type: 'TIMESTAMP' },
      { name: 'actual_time', type: 'TIMESTAMP' },
      { name: 'delivery_time_minutes', type: 'FLOAT' },
      { name: 'distance_km', type: 'FLOAT' },
      { name: 'delivery_status', type: 'STRING' },
      { name: 'reasons_if_delayed', type: 'STRING' },
    ],
  },
  {
    file: 'blinkit_customer_feedback',
    table: 'customer_feedback',
    schema: [
      { name: 'feedback_id', type: 'INTEGER' },
      { name: 'order_id', type: 'INTEGER' },
      { name: 'customer_id', type: 'INTEGER' },
      { name: 'rating', type: 'INTEGER' },
      { name: 'feedback_text', type: 'STRING' },
      { name: 'feedback_category', type: 'STRING' },
      { name: 'sentiment', type: 'STRING' },
      { name: 'feedback_date', type: 'DATE' },
    ],
  },
  {
    file: 'blinkit_marketing_performance',
    table: 'marketing_performance',
    schema: [
      { name: 'campaign_id', type: 'INTEGER' },
      { name: 'campaign_name', type: 'STRING' },
      { name: 'date', type: 'DATE' },
      { name: 'target_audience', type: 'STRING' },
      { name: 'channel', type: 'STRING' },
      { name: 'impressions', type: 'INTEGER' },
      { name: 'clicks', type: 'INTEGER' },
      { name: 'conversions', type: 'INTEGER' },
      { name: 'spend', type: 'FLOAT' },
      { name: 'revenue_generated', type: 'FLOAT' },
      { name: 'roas', type: 'FLOAT' },
    ],
  },
  {
    file: 'blinkit_inventory',
    table: 'inventory',
    schema: [
      { name: 'product_id', type: 'INTEGER' },
      { name: 'date', type: 'STRING' },  // DD-MM-YYYY format, load as string
      { name: 'stock_received', type: 'INTEGER' },
      { name: 'damaged_stock', type: 'INTEGER' },
    ],
  },
];

// ── Main ──────────────────────────────────────────
async function main() {
  console.log(`\n🔷  NEXUS — BigQuery Data Uploader`);
  console.log(`   Project : ${PROJECT_ID}`);
  console.log(`   Dataset : ${DATASET}`);
  console.log(`   CSV Dir : ${CSV_DIR}\n`);

  // 1. Create dataset if it doesn't exist
  try {
    await bq.createDataset(DATASET, { location: 'US' });
    console.log(`✅  Created dataset: ${DATASET}`);
  } catch (err) {
    if (err.code === 409) {
      console.log(`ℹ️  Dataset "${DATASET}" already exists`);
    } else {
      throw err;
    }
  }

  // 2. Upload each CSV
  for (const t of tables) {
    const filePath = path.join(CSV_DIR, `${t.file}.csv`);
    console.log(`\n📤  Uploading ${t.file}.csv → ${DATASET}.${t.table}`);

    try {
      const [job] = await bq
        .dataset(DATASET)
        .table(t.table)
        .load(filePath, {
          sourceFormat: 'CSV',
          skipLeadingRows: 1,
          schema: { fields: t.schema },
          writeDisposition: 'WRITE_TRUNCATE', // overwrite if exists
          allowQuotedNewlines: true,
          allowJaggedRows: true,
        });

      const errors = job.status?.errors;
      if (errors && errors.length > 0) {
        console.error(`   ⚠️  Loaded with ${errors.length} error(s):`);
        errors.slice(0, 3).forEach(e => console.error(`      - ${e.message}`));
      } else {
        console.log(`   ✅  Success`);
      }
    } catch (err) {
      console.error(`   ❌  Failed: ${err.message}`);
    }
  }

  console.log('\n🏁  Upload complete.\n');
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
