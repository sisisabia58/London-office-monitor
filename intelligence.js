const partyKey=s=>String(s??'').trim().replace(/\s+/g,' ').toLowerCase();
function investors(rows){
 const groups=new Map();
 for(const t of rows){
  if(t.status!=='Completed')continue;
  for(const side of ['buyer','seller']){
   const k=partyKey(t[side]);
   if(!k||/^(?:n\/?a|tbc|unknown|undisclosed.*|not (?:disclosed|known|reported)|confidential|[-–—]+)$/.test(k))continue;
   if(!groups.has(k))groups.set(k,{name:t[side].trim(),key:k,buyer:0,seller:0,buys:0,sales:0,priced:0,deals:new Set()});
   const p=groups.get(k);
   p.deals.add(t.id);p[side==='buyer'?'buys':'sales']++;
   if(t.price>0){p[side]+=t.price;p.priced++;}
   p.net=p.buyer-p.seller;p.count=p.deals.size;
  }
 }
 return [...groups.values()];
}
let focusParty='',partyList=[];
function showInvestors(){
 const rows=filtered.filter(t=>t.status==='Completed'),order=$('rank-order').value;
 const q=partyKey($('party-search').value);
 partyList=rollupRows(rows).filter(p=>(p.key.includes(q)||p.person?.aliases?.some(a=>a.includes(q)))&&(order==='buyer'?p.buys:order==='seller'?p.sales:true))
 .sort((a,b)=>(order==='count'?0:Number(!!b.priced)-Number(!!a.priced))||b[order]-a[order]||b.count-a.count||a.name.localeCompare(b.name));
 const p=partyList.find(x=>x.key===focusParty)||partyList[0];
 focusParty=p?.key||'';
 $('follow').disabled=!p||!!directory&&!p.person;
 $('party-note').textContent=partyList.length+' results · '+rows.length+' filtered completions · '+rows.filter(t=>t.price>0).length+' priced. Net uses the selected volume basis.';
 $('party-table').innerHTML=partyList.map((x,i)=>'<tr class="'+(x===p?'chosen':'')+'"><td><button data-investor="'+i+'">'+(i+1)+'. '+esc(x.name)+'</button></td><td>'+x.buys+'</td><td>'+x.sales+'</td><td>'+(x.buyer?shortPrice(x.buyer):'—')+'</td><td>'+(x.seller?shortPrice(x.seller):'—')+'</td><td>'+(x.priced&&!x.partial?(x.net<0?'−':'')+shortPrice(Math.abs(x.net)):'—')+'</td></tr>').join('')||'<tr><td colspan="6">No matching investors</td></tr>';
 const deals=p?rows.filter(t=>p.deals.has(t.id)):[];
 const yields=deals.map(selectedYield).filter(Number.isFinite);
 const areas=new Map();
 for(const t of deals)areas.set(marketOf(t),(areas.get(marketOf(t))||0)+1);
 const markets=[...areas].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([name,n])=>name+' ('+n+')').join(' · ');
 $('party-profile').innerHTML=p?'<div><b>'+esc(p.name)+'</b><small>'+p.buys+' purchases · '+p.sales+' sales · '+deals.length+' distinct deals</small>'+profileSummary(p)+'<small>'+esc(markets)+'</small><small>'+esc($('basis').selectedOptions[0].text)+' · '+averageYield(yields)+' ('+yields.length+' of '+deals.length+')</small></div><button class="button" id="party-deals">View deals ('+deals.length+')</button>':'';
 if(!p)$('party-profile').textContent='No matching groups. Clear the investor search or change the grouping.';
 if($('profile-edit'))$('profile-edit').onclick=()=>openMaster(p.person.investor_id);
 if(p)$('party-deals').onclick=()=>{drill={label:p.name,test:t=>p.deals.has(t.id)};view('ledger');refresh();};
}
$('party-table').onclick=e=>{const p=partyList[e.target.dataset.investor];if(p){focusParty=p.key;showInvestors();}};
$('party-search').oninput=$('rank-order').onchange=()=>{focusParty='';showInvestors();$('party-scroll').scrollTop=0;};
$('follow').onclick=()=>{const form=$('alert-form');form.reset();form.elements.party.value=partyList.find(p=>p.key===focusParty).name;form.elements.party.focus();};
const referenceRates=[
 {name:'Bank Rate',value:4,date:'2026-12-11',url:'https://www.bankofengland.co.uk/boeapps/database/Bank-Rate.asp'},
 {name:'10-year gilt · par yield',value:5.0741,date:'2026-12-10',url:'https://www.bankofengland.co.uk/boeapps/database/fromshowcolumns.asp?SeriesCodes=IUDMNPY&UsingCodes=Y&Datefrom=01/Sep/2026&Dateto=now&html.x=yes'},
 {name:'CPI · annual change',value:3.6,date:'2026-10-01',url:'https://www.ons.gov.uk/economy/inflationandpriceindices/timeseries/d7g7/mm23'}
];
let rates=referenceRates.map(x=>({...x})),askedRates=false;
function dateLabel(date,monthly=false){
 return new Date(date+'T00:00:00Z').toLocaleDateString('en-GB',{day:monthly?undefined:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
}
function showRates(){
 const vals=filtered.filter(t=>t.status==='Completed').map(selectedYield).filter(Number.isFinite);
 const diff=vals.length?Math.round((vals.reduce((a,b)=>a+b,0)/vals.length-rates[1].value)*100):null;
 $('rate-grid').innerHTML=rates.map((r,i)=>'<article><a href="'+r.url+'" target="_blank" rel="noopener">'+r.name+' ↗</a><strong>'+niy(r.value)+'</strong><small>'+dateLabel(r.date,i===2)+' · '+(r.fetched?'Source update':'Snapshot')+'</small></article>').join('')+
 '<article>Yield less gilt<strong>'+(diff==null?'—':(diff>0?'+':'')+diff+' bp')+'</strong><small>'+esc($('basis').selectedOptions[0].text)+' · '+vals.length+' sales</small></article>';
}
async function updateRates(){
 askedRates=true;$('rates-reload').disabled=true;
 $('rate-note').textContent='Checking Bank of England and ONS data…';
 let updated=0;
 try{
  const res=await fetch('/api/indicators',{signal:AbortSignal.timeout(11000)});
  if(!res.ok)throw Error();
  const sets=await res.json();
  rates.forEach((r,i)=>{
   const point=sets[i]?.at(-1);
   if(point&&Number.isFinite(point.value)&&/^\d{4}-\d\d-\d\d$/.test(point.date)&&point.date>=r.date){Object.assign(r,point,{fetched:true});updated++;}
  });
 }catch{}
 $('rate-note').textContent=(updated===3?'All sources checked. ':updated+' of 3 series refreshed. Other figures retain their displayed dates. ')+
 'The spread compares the filtered mean yield with the gilt on '+dateLabel(rates[1].date)+', regardless of sale date. 100 bp = 1 percentage point.';
 $('rates-reload').disabled=false;showRates();
}
$('rates-reload').onclick=updateRates;
function fitsAlert(t,r){
 const y=r.basis==='niy'?t.yield:r.basis==='reported'?t.reported_yield:r.basis==='other'?(t.yield==null?t.reported_yield:null):t.yield??t.reported_yield;
 return !t.sample&&(!r.party||(typeof aliasMatches==='function'&&aliasMatches(t,partyKey(r.party)))||[t.buyer,t.seller].some(v=>partyKey(v).includes(partyKey(r.party))))&&
 (!r.place||[areaOf(t),marketOf(t)].some(v=>partyKey(v).includes(partyKey(r.place))))&&
 (!r.stage||t.status===r.stage)&&(!r.amount||(Number.isFinite(t.price)&&t.price>=Number(r.amount)*1e6))&&
 (!r.rate||(Number.isFinite(y)&&y>=Number(r.rate)));
}
function alertTitle(r){
 return [r.party,r.place,r.stage,r.amount&&'≥ £'+r.amount+'m',r.rate&&'≥ '+r.rate+'% '+({all:'yield',niy:'NIY',reported:'reported (legacy)',other:'reported excluding NIY'}[r.basis])].filter(Boolean).join(' · ')||'All transactions';
}
function alertMatches(r,records){
 return new Map(records.filter(t=>fitsAlert(t,r)).map(t=>[t.id,JSON.stringify([t.status,t.price,t.yield,t.reported_yield,t.date,t.buyer,t.seller,t.area,t.market,t.asset])]));
}
function assessAlerts(rules,records){
 let changed=false;
 for(const r of rules){
  const before=new Map(r.known),after=alertMatches(r,records);
  for(const [id,sig] of after){
   if(before.get(id)!==sig){r.pending=[id,...r.pending.filter(k=>k!==id)];changed=true;}
  }
  if(before.size!==after.size)changed=true;
  r.pending=r.pending.filter(id=>after.has(id));
  r.known=[...after];
 }
 return changed;
}
let alertScope='',rules=[],checkedAt='',alertWarning='';
function storeAlerts(){
 try{localStorage.setItem(alertScope,JSON.stringify(rules));alertWarning='';}
 catch{alertWarning='Storage unavailable. Changes apply only to this tab. ';}
}
function loadAlerts(scope){
 alertScope='office-alerts-v1-'+scope;
 try{rules=JSON.parse(localStorage.getItem(alertScope)||'[]');if(!Array.isArray(rules))rules=[];}catch{rules=[];}
}
for(const s of statuses)$('alert-form').elements.stage.add(new Option(s,s));
function renderAlerts(){
 if(alertScope&&assessAlerts(rules,data.records))storeAlerts();
 const pending=new Set(rules.flatMap(r=>r.pending));
 $('alert-badge').textContent=$('alerts-number').textContent=pending.size||'';
 if($('intel').hidden)return;
 $('alert-places').replaceChildren(...sortedUnique(data.records.flatMap(t=>[areaOf(t),marketOf(t)])).map(v=>new Option(v,v)));
 $('alerts-info').textContent=alertWarning+'Saved in this browser. New or changed matches across all saved deals appear here. Samples are excluded. '+(databaseReady?'Checks every 5 minutes while visible. ':'Using browser deals only. ')+checkedAt;
 $('alert-rules').innerHTML=rules.map((r,i)=>'<div class="alert-row"><div>'+esc(alertTitle(r))+'<small>'+r.known.length+' matching now · '+r.pending.length+' unread</small></div><button class="button" data-remove-rule="'+i+'">Remove</button></div>').join('');
 $('read-all').disabled=!pending.size;
 $('alert-events').innerHTML=data.records.filter(t=>pending.has(t.id)).map(t=>'<div class="alert-row"><div><button data-alert-deal="'+esc(t.id)+'">'+esc(t.asset)+'</button><small>'+esc(t.status)+' · '+shortPrice(t.price)+' · '+esc(marketOf(t))+'</small><small>'+esc(rules.filter(r=>r.pending.includes(t.id)).map(alertTitle).join(' / '))+'</small></div><button class="button" data-dismiss-alert="'+esc(t.id)+'">Read</button></div>').join('')||'<p class="empt">No unread matches</p>';
}
$('alert-form').onsubmit=async e=>{
 e.preventDefault();const form=e.currentTarget;await startup;
 const r=Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
 if(rules.some(x=>alertTitle(x)===alertTitle(r)))return message('This alert already exists.');
 r.known=[...alertMatches(r,data.records)];r.pending=[];
 rules.unshift(r);storeAlerts();renderAlerts();form.reset();message('Alert created. Existing matches are the baseline.');
};
$('alert-rules').onclick=e=>{
 const i=e.target.dataset.removeRule;
 if(i!=null){rules.splice(+i,1);storeAlerts();renderAlerts();}
};
function markSeen(id){
 for(const r of rules)r.pending=id?r.pending.filter(k=>k!==id):[];
 storeAlerts();renderAlerts();
}
$('read-all').onclick=()=>markSeen();
$('alert-events').onclick=e=>{
 const {alertDeal,dismissAlert}=e.target.dataset;
 if(dismissAlert)markSeen(dismissAlert);
 if(alertDeal){
  markSeen(alertDeal);clearFilters();options();drill={label:'Alert match',test:t=>t.id===alertDeal};view('ledger');refresh();
 }
};
async function checkAlerts(){
 await startup;
 if(!databaseReady){renderAlerts();message('Checked saved browser transactions only.');return;}
 if(saving||$('check-alerts').disabled||$('editor').open||$('master-dialog').open)return;
 $('check-alerts').disabled=true;
 try{
  const start=revision,result=await workspace();
  if(start!==revision||saving||$('editor').open)return;
  if(alertScope!=='office-alerts-v1-'+result.alertScope){checkedAt='Account changed. Reload to continue.';return;}
  checkedAt='Checked '+new Date().toLocaleTimeString('en-GB')+'.';
  if(result.revision>revision){useWorkspace(result);options();refresh();}
 }catch{checkedAt='Could not reach Neon. Last loaded records retained.';}
 finally{$('check-alerts').disabled=false;renderAlerts();}
}
$('check-alerts').onclick=checkAlerts;
setInterval(()=>{if(!document.hidden&&rules.length&&databaseReady)checkAlerts();},300000);
function showIntelligence(){
 renderAlerts();
 if(!$('intel').hidden){if($('market').dataset.mode==='intel')showInvestors();else{showRates();if(!askedRates)updateRates();}}
}
