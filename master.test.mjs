import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const src=readFileSync('master.js','utf8');
const {rollInvestors,setDirectory,aliasMatches}=new Function('partyKey',src.slice(0,src.indexOf("for(const id of ['rollup','valuation'])"))+';return {rollInvestors,setDirectory,aliasMatches}')(x=>(x||'').toLowerCase());
const sales=[{id:'qa',price:1e8}];
const people=[
 {investor_id:1,name:'Fund A',origin:'Canada',aliases:['alpha']},
 {investor_id:2,name:'Fund B',headquarters:'Singapore'},
 {investor_id:3,name:'Manager C'}
];
const links=people.map(({investor_id},i)=>({investor_id,side:'buyer',deal_id:'qa',vehicle:'JV',reviewed:true,role:i===2?'Manager':'Principal',allocation_pct:null}));
setDirectory({people,links});
assert.equal(rollInvestors(sales,'vehicle','participating').list[0].buyer,1e8);
assert.equal(rollInvestors(sales,'name','allocated').allocated,0);
assert.equal(rollInvestors(sales,'name','managed').list[0].name,'Manager C');
assert.equal(rollInvestors(sales,'origin','participating').list.length,1);
assert.equal(rollInvestors(sales,'region','participating').list[0].name,'North America');
assert(aliasMatches(sales[0],'alpha'));
links[0].allocation_pct=65;links[1].allocation_pct=35;
assert.equal(rollInvestors(sales,'name','allocated').list[0].buyer,65e6);
assert.equal(rollInvestors(sales,'vehicle','allocated').list[0].buyer,1e8);
console.log('Investor alias, JV, allocation, management and origin tests passed');

links[2].reviewed=false;
assert.equal(rollInvestors(sales,'name','managed').list.length,0);
assert.equal(rollInvestors(sales,'origin','participating').coveredIds.size,1);
