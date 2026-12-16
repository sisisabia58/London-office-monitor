import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const code=readFileSync('database.mjs','utf8').replace(/^import .*\n/,'').replace('export async','async');
const records=Array.from({length:238},(_,i)=>({id:'test-'+i,asset:'Sample '+i,date:'2025-01-01'}));
const state={records,watch:['test-1']};
for(const scenario of ['denied','error','unavailable','stale','readonly','full']){
 const sql=async (parts,...args)=>{
  const q=parts.join('?');
  if(q.includes('SELECT revision, state')){assert.deepEqual(args,['test']);return [{revision:6,state}];}
  if(q.includes('has_table_privilege')){
    if(scenario==='unavailable')throw Object.assign(Error(),{code:'42P01'});
    return [{readable:scenario!=='denied',editable:scenario==='full'}];
  }
  assert(q.includes('lom_directory'));assert.deepEqual(args,['test','test']);
  assert.notEqual(scenario,'denied');
  if(scenario==='error')throw Object.assign(Error(),{code:'42501'});
  return [{revision:scenario==='stale'?7:6,directory:{people:[],links:[]}}];
 };
 const handler=new Function('neon',code+';return handleDatabase;')(()=>sql);
 const req=new Request('https://example.test/api/workspace',{headers:{'oai-authenticated-user-id':'test'}});
 const res=await handler(req,{DATABASE_URL:'test'});
 assert.equal(res.status,200);
 const result=await res.json();
 assert.deepEqual(result.records,records);
 assert.deepEqual(result.watch,state.watch);
 if(['full','readonly'].includes(scenario))assert.equal(result.directory.editable,scenario==='full');
 else assert.equal(result.directory,null);
 console.log(scenario,res.status,result.records.length);
}
