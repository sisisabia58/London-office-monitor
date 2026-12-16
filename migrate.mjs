import { readFile } from 'node:fs/promises';
import { neon } from '@neondatabase/serverless';

const connection = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connection) throw new Error('DATABASE_URL is required.');
const sql = neon(connection);
await sql.query(await readFile(new URL('./migrations/001_monitor_state.sql', import.meta.url), 'utf8'));
console.log('Applied 001_monitor_state.sql');
const upgrade=await readFile(new URL('./migrations/002_investors.sql',import.meta.url),'utf8');
const [schema]=await sql`select to_regclass('lom_investors') as existing`;
if(!schema.existing)await sql.transaction(upgrade.split('\n-- next\n').map(s=>sql.query(s)));
