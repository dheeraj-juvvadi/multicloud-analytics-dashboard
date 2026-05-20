import 'dotenv/config';
import { BigQuery } from '@google-cloud/bigquery';

const bq = new BigQuery({
  projectId: 'project-1e5a67ff-7d44-47eb-893',
  keyFilename: '../project-1e5a67ff-7d44-47eb-893-0ee710a41826.json',
});

const amount = Number(process.argv[2]) || 5000;

const sql = `
  UPDATE \`project-1e5a67ff-7d44-47eb-893.blinkit_analytics.orders\`
  SET order_total = order_total + ${amount}
  WHERE order_id = (
    SELECT MIN(order_id)
    FROM \`project-1e5a67ff-7d44-47eb-893.blinkit_analytics.orders\`
  )
`;

const [job] = await bq.query({ query: sql, location: 'US' });
console.log(`✅ Revenue updated by +₹${amount.toLocaleString('en-IN')}`);
