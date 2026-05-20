import 'dotenv/config';
import { Storage } from '@google-cloud/storage';
import { BigQuery } from '@google-cloud/bigquery';

const PROJECT_ID = 'project-1e5a67ff-7d44-47eb-893';
const KEY = '../project-1e5a67ff-7d44-47eb-893-0ee710a41826.json';

const storage = new Storage({ projectId: PROJECT_ID, keyFilename: KEY });
const bq = new BigQuery({ projectId: PROJECT_ID, keyFilename: KEY });

async function test() {
  // Test 1: List GCS buckets
  console.log('── TEST 1: GCS Bucket Access ──');
  try {
    const [buckets] = await storage.getBuckets();
    console.log('✅  Buckets found:', buckets.length);
    buckets.forEach(b => console.log('    -', b.name));
  } catch (err) {
    console.log('❌  Bucket list failed:', err.code, err.message?.slice(0, 150));
  }

  // Test 2: List BigQuery datasets
  console.log('\n── TEST 2: BigQuery Dataset List ──');
  try {
    const [datasets] = await bq.getDatasets();
    console.log('✅  Datasets found:', datasets.length);
    datasets.forEach(d => console.log('    -', d.id));
  } catch (err) {
    console.log('❌  BigQuery list failed:', err.code, err.message?.slice(0, 150));
  }

  // Test 3: BigQuery query
  console.log('\n── TEST 3: BigQuery Query ──');
  try {
    const [rows] = await bq.query({ query: 'SELECT 1 AS test', location: 'US' });
    console.log('✅  Query works:', rows);
  } catch (err) {
    console.log('❌  BigQuery query failed:', err.code, err.message?.slice(0, 150));
  }
}

test().then(() => console.log('\n🏁  Tests complete.'));
