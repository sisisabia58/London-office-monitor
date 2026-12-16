import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
const part=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const selected=value=>new Function('$',part('function selectedYield(', "$('basis').onchange")+';return selectedYield')(()=>({value}));
const rows=[{yield:3.5,reported_yield:3.5},{yield:null,reported_yield:5},{yield:6},{yield:null,reported_yield:null}];
for(const [k,want] of Object.entries({all:[3.5,5,6],niy:[3.5,6],reported:[5]}))assert.deepEqual(rows.map(selected(k)).filter(Number.isFinite),want);
const existing={id:'1',asset:'Alpha',date:'2026-02-01'};
const button={remove(){this.mounted=false}};
const test=(records,watch)=>{
 const run=new Function('data','browserData','samples','key','$','databaseReady',part('function browserImport()', 'async function loadWorkspace()')+';updateStorageNote();return browserImport()');
 const result=run({records:[existing],watch:[]},{records,watch},[],t=>t.asset,id=>id==='migrate-browser'?button:{querySelector:()=>({prepend(b){b.mounted=true}})},true);
 return [button.mounted,result.added,result.stars];
};
assert.deepEqual(test([],[]),[false,0,0]);
assert.deepEqual(test([existing],['missing']),[false,0,0]);
assert.deepEqual(test([existing],['1']),[true,0,1]);
assert.deepEqual(test([{...existing,id:'2',asset:'Beta'}],[]),[true,1,0]);
console.log('Exclusive yield groups and conditional import controls passed');
