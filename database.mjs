import { neon } from '@neondatabase/serverless';

const starterId = 'seed:uk-office-tracker-2018-2023';
const empty = { revision: 0, records: [], watch: [] };
const stages = new Set(['Marketed', 'Under offer', 'Exchanged', 'Completed']);
const verification = new Set(['Verified', 'Unverified', 'Fictional']);
const json = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
});

const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
const validNumber = (number, minimum, maximum) => number === null
  || (typeof number === 'number' && Number.isFinite(number) && number >= minimum && number <= maximum);

function validRecord(record) {
  if (!record || !validId(record.id) || !validDate(record.date) || !stages.has(record.status)
    || !verification.has(record.verification) || typeof record.sample !== 'boolean'
    || typeof record.asset !== 'string' || !record.asset.trim()) return false;
  if (!['asset','address','market','buyer','seller','source'].every(key =>
    typeof record[key] === 'string' && record[key].length <= 2048)) return false;
  if (record.source && !URL.canParse(record.source)) return false;
  if (record.source && !['https:', 'http:'].includes(new URL(record.source).protocol)) return false;
  if ((record.lat === null) !== (record.lng === null)) return false;
  if (!validNumber(record.lat, -90, 90) || !validNumber(record.lng, -180, 180)
    || !validNumber(record.price, 0, Number.MAX_SAFE_INTEGER)
    || !validNumber(record.nla, 0, Number.MAX_SAFE_INTEGER)
    || !validNumber(record.yield, 0, 100)
    || !validNumber(record.reported_yield ?? null, 0, 100)
    || !validNumber(record.reported_psf ?? null, 0, Number.MAX_SAFE_INTEGER)) return false;
  if (record.date_precision !== undefined && !['day', 'quarter'].includes(record.date_precision)) return false;
  if (!['area','source_name','data_note'].every(key => record[key] === undefined
    || (typeof record[key] === 'string' && record[key].length <= 2048))) return false;
  if (record.source_row !== undefined && record.source_row !== null
    && (!Number.isSafeInteger(record.source_row) || record.source_row < 1)) return false;
  return record.history === undefined || (Array.isArray(record.history)
    && record.history.every(item => item && validDate(item.date) && stages.has(item.status)));
}

function workspaceView(row) {
  if (!row) return empty;
  return { revision: row.revision, records: row.state.records, watch: row.state.watch };
}

function dealKey(record) {
  return JSON.stringify([record.asset.trim().toLowerCase(), record.date]);
}

function quarterKey(record) {
  const quarter = Math.ceil(Number(record.date.slice(5, 7)) / 3);
  return JSON.stringify([record.asset.trim().toLowerCase(), record.date.slice(0, 4), quarter, record.price]);
}

async function readWorkspace(sql, userId, canImport) {
  const read = async id => (await sql`SELECT revision, state FROM london_office_monitor_state WHERE user_id = ${id}`)[0];
  let row = await read(userId);
  if (!canImport || row?.state.starter_imported) return workspaceView(row);
  const seed = await read(starterId);
  if (!seed?.state.records.length || !seed.state.records.every(validRecord)) {
    throw new Error('The starter transactions are unavailable.');
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    if (row?.state.starter_imported) return workspaceView(row);
    const current = workspaceView(row);
    const keys = new Set(current.records.map(dealKey));
    const quarters = new Set(current.records.map(quarterKey));
    const ids = new Set(current.records.map(record => record.id));
    const records = [...current.records];
    for (const record of seed.state.records) {
      if (ids.has(record.id) || keys.has(dealKey(record)) || quarters.has(quarterKey(record))) continue;
      records.push(record);
      keys.add(dealKey(record));
      quarters.add(quarterKey(record));
      ids.add(record.id);
    }
    const next = JSON.stringify({ records, watch: current.watch, starter_imported: true });
    const [saved] = row
      ? await sql`UPDATE london_office_monitor_state
          SET state = ${next}::jsonb, revision = revision + 1, updated_at = now()
          WHERE user_id = ${userId} AND revision = ${current.revision} RETURNING revision, state`
      : await sql`INSERT INTO london_office_monitor_state (user_id, revision, state)
          VALUES (${userId}, 1, ${next}::jsonb) ON CONFLICT (user_id) DO NOTHING RETURNING revision, state`;
    if (saved) return workspaceView(saved);
    row = await read(userId);
  }
  return workspaceView(row);
}

export async function handleDatabase(request, env) {
  const userId = request.headers.get('oai-authenticated-user-id');
  if (!userId || userId === starterId) return json({ error: 'Sign in to access your transactions.' }, 401);
  if (!env.DATABASE_URL) return json({ error: 'Database is not configured.' }, 503);

  const sql = neon(env.DATABASE_URL);
  async function enrich(state){
    // Investor metadata is optional. Never discard a successful read or write if enrichment fails.
    const basic={...state,directory:null};
    try {
      const [access]=await sql`SELECT has_table_privilege('public.lom_current','SELECT') AND has_table_privilege('public.lom_investors','SELECT') AND has_table_privilege('public.lom_aliases','SELECT') AND has_table_privilege('public.lom_participants','SELECT') AND has_table_privilege('public.lom_deals','SELECT') AS readable, has_table_privilege('public.lom_review_log','INSERT') AND has_table_privilege('public.lom_participants','DELETE') AND NOT EXISTS (SELECT 1 FROM (VALUES ('public.lom_investors'),('public.lom_aliases'),('public.lom_participants'),('public.lom_deals')) AS t(rel) WHERE NOT has_table_privilege(rel,'INSERT') OR NOT has_table_privilege(rel,'UPDATE')) AS editable`;
      if(!access?.readable)return basic;
      const [row]=await sql`SELECT revision,lom_directory(${userId}) directory FROM london_office_monitor_state WHERE user_id=${userId}`;
      if(row?.revision!==state.revision||!Array.isArray(row.directory?.links)||!Array.isArray(row.directory?.people))return basic;
      return {...state,directory:{...row.directory,editable:access.editable===true}};
    }catch(error){
      console.warn('Investor enrichment unavailable',error?.code||'query failed');
      return basic;
    }
  }
  try {
    if (request.method === 'GET') {
      const email = request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
      const owner = env.STARTER_DEALS_OWNER_EMAIL?.trim().toLowerCase();
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('office-alerts:'+userId));
      const alertScope=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
      return json(await enrich({...await readWorkspace(sql, userId, Boolean(owner && email === owner)),alertScope}));
    }
    if (request.method !== 'PUT') return json({ error: 'Method not allowed.' }, 405);
    if (request.headers.get('origin') !== new URL(request.url).origin
      || request.headers.get('content-type')?.split(';')[0] !== 'application/json') {
      return json({ error: 'Expected a same-origin JSON request.' }, 403);
    }

    const body = await request.text();
    if (new TextEncoder().encode(body).length > 5_000_000) return json({ error: 'Transaction data exceeds 5 MB.' }, 413);
    let input;
    try { input = JSON.parse(body); }
    catch { return json({ error: 'Invalid JSON.' }, 400); }
    if(input?.review){
      const a=input.review;
      const text=v=>typeof v==='string'&&v.length<=2048;
      const id=v=>Number.isSafeInteger(+v)&&+v>0;
      const row=x=>x&&text(x.name)&&text(x.country)&&['Principal','Manager','Adviser'].includes(x.role)
        &&(x.pct===''||(x.role==='Principal'&&x.name.trim()&&/^\d{1,3}(\.\d{1,6})?$/.test(x.pct)&&+x.pct>0&&+x.pct<=100));
      if(!Number.isSafeInteger(input.revision)||!text(a.proof)||!a.proof.trim()||
        !(a.mode==='profile'&&id(a.id)&&['group_name','kind','headquarters','origin','listing','strategy'].every(k=>text(a[k]))
        ||a.mode==='merge'&&id(a.id)&&id(a.target)
        ||a.mode==='side'&&validId(a.deal)&&['buyer','seller'].includes(a.side)&&text(a.vehicle)&&Array.isArray(a.rows)&&a.rows.length&&a.rows.length<=50&&a.rows.every(row)))
        return json({error:'Check all fields and add evidence.'},400);
      try{
        const [out]=await sql`SELECT lom_review(${userId},${input.revision},${JSON.stringify(a)}::jsonb) revision`;
        if(!out.revision)return json({error:'Workspace changed. Reload and review again.'},409);
        return json(await enrich({revision:out.revision}));
      }catch{return json({error:'Review not confirmed. Check for duplicate participants or excess allocations and reload.'},400);}
    }
    if (!input || !Number.isSafeInteger(input.revision) || input.revision < 0
      || !Array.isArray(input.records) || !input.records.every(validRecord)
      || !Array.isArray(input.watch) || !input.watch.every(validId)) {
      return json({ error: 'Invalid transactions or watchlist.' }, 400);
    }
    const ids = new Set(input.records.map(record => record.id));
    const keys = new Set(input.records.map(dealKey));
    if (ids.size !== input.records.length || keys.size !== input.records.length) {
      return json({ error: 'Duplicate transactions.' }, 400);
    }
    const state = { records: input.records, watch: [...new Set(input.watch)] };
    const [saved] = input.revision === 0
      ? await sql`
          INSERT INTO london_office_monitor_state (user_id, revision, state)
          VALUES (${userId}, 1, ${JSON.stringify(state)}::jsonb)
          ON CONFLICT (user_id) DO NOTHING RETURNING revision`
      : await sql`
          UPDATE london_office_monitor_state
          SET state = state || ${JSON.stringify(state)}::jsonb, revision = revision + 1, updated_at = now()
          WHERE user_id = ${userId} AND revision = ${input.revision} RETURNING revision`;
    if (!saved) return json({ error: 'This workspace changed in another tab or device. Reload before saving again.' }, 409);
    return json(await enrich({revision:saved.revision,...state}));
  } catch (error) {
    console.error('Workspace database request failed',error?.code||'query failed');
    if(error?.code==='42501'&&request.method==='PUT')return json({error:'This transaction could not be saved because the investor tables are read-only.'},403);
    return json({ error: 'Database request failed. Try again shortly.' }, 503);
  }
}
