let directory=null,profiles=new Map(),members=new Map();
function setDirectory(dir){
 directory=dir;
 profiles=new Map((dir?.people||[]).map(p=>[p.investor_id,p]));
 members=new Map();
 for(const p of dir?.links||[]){
  if(!members.has(p.deal_id))members.set(p.deal_id,[]);
  members.get(p.deal_id).push(p);
 }
}
function originGroup(country,group){
 if(!country)return null;
 if(group==='origin')return country;
 const c=partyKey(country);
 if(['uk','united kingdom','great britain'].includes(c))return group==='domestic'?'UK':'Europe';
 const regions={'Asia-Pacific':'australia|japan|china|south korea|singapore|malaysia|hong kong|indonesia|india|taiwan|new zealand|thailand','North America':'united states|usa|us|canada|mexico','Europe':'norway|netherlands|switzerland|france|spain|germany|denmark|ireland|italy|austria|sweden|belgium|finland|luxembourg','Middle East':'united arab emirates|uae|qatar|saudi arabia|kuwait|israel|bahrain|oman'};
 const region=Object.keys(regions).find(k=>regions[k].split('|').includes(c));
 return group==='domestic'?(region?'Overseas':'Other / review'):region||'Other / review';
}
function rollInvestors(rows,group,basis){
 const groups=new Map(),covered=new Set(),allocated=new Set(),salesCovered=new Set();
 for(const t of rows){
  const counted=new Set();
  for(const l of members.get(t.id)||[]){
   const person=profiles.get(l.investor_id);
   if(!person||(basis==='managed'&&!l.reviewed)||l.role!==(basis==='managed'?'Manager':'Principal'))continue;
   const name=group==='group_name'?person.group_name||person.name:group==='vehicle'?l.vehicle:['origin','region','domestic'].includes(group)?originGroup(l.capital_country||person.origin,group):person[group];
   if(!name)continue;
   const key=partyKey(name),side=l.side,code=side+':'+key;
   if(!groups.has(key))groups.set(key,{key,name,person:group==='name'?person:null,buys:0,sales:0,buyer:0,seller:0,priced:0,net:0,deals:new Set(),count:0,partial:false});
   const p=groups.get(key);
   if(!counted.has(code)){
    p[side==='buyer'?'buys':'sales']++;p.deals.add(t.id);p.count=p.deals.size;
    if(t.price>0&&basis!=='allocated'){p[side]+=t.price;p.priced++;}
   }
   counted.add(code);
   if(side==='buyer')covered.add(t.id);else salesCovered.add(t.id);
   if(basis==='allocated'){
    if(t.price>0&&l.allocation_pct>0){p[side]+=t.price*l.allocation_pct/100;p.priced++;allocated.add(t.id);}
    else p.partial=true;
   }
   p.net=p.buyer-p.seller;
  }
 }
 return {list:[...groups.values()],covered:covered.size,allocated:allocated.size,coveredIds:covered,salesCovered};
}
function rollupRows(rows){
 const active=rows.filter(t=>!t.sample);
 investorCoverage(active);
 const g=$('rollup').value,b=$('valuation').value;
 for(const id of ['rollup','valuation','review-open'])$(id).disabled=!directory;
 $('review-open').disabled=!directory?.editable;
 $('review-open').textContent=directory&&!directory.editable?'Review unavailable':'Review participants';
 $('party-table').closest('table').querySelector('th').textContent=directory?$('rollup').selectedOptions[0].text:'Investor';
 if(!directory){
  $('master-note').textContent='Showing names as recorded on each deal. Investor grouping and profile editing are unavailable.';
  return investors(rows);
 }
 const r=rollInvestors(active,g,b);
 const side=$('rank-order').value==='seller'?'seller':'buyer';
 const ids=side==='buyer'?r.coveredIds:r.salesCovered;
 const gaps=active.filter(t=>!ids.has(t.id));
 const joint=active.filter(t=>(members.get(t.id)||[]).filter(l=>l.side===side&&l.role==='Principal'&&l.investor_id).length>1).length;
 const description=b==='allocated'?'Only confirmed shares contribute to volume. Incomplete splits have no net figure.':b==='managed'?'Only reviewed manager roles are included.':'Full deal price per group. '+joint+' deals with multiple '+side+'s. Adding groups may count a deal twice.';
 $('master-note').textContent=ids.size+' of '+active.length+' deals with '+side+' information for this grouping. '+description+
 (['origin','region','domestic'].includes(g)?' Origin uses deal evidence first, then the capital provider.':'')+
 (g==='group_name'?' Standalone names shown when parent is unknown.':'')+
 (g==='kind'?' Includes provisional classifications.':'')+(active.length<rows.length?' Samples excluded.':'');
 if(gaps.length){
  const open=document.createElement('button');
  open.className='button';open.textContent='Unknown / unclassified · '+gaps.length+' deals ↗';
  const pending=new Set(gaps.map(t=>t.id)),label='Missing '+side+' · '+$('rollup').selectedOptions[0].text;
  open.onclick=()=>{drill={label,test:t=>pending.has(t.id)};view('ledger');refresh();};
  $('master-note').append(' ',open);
 }
 return r.list;
}
function profileSummary(p){
 if(!p?.person)return '';
 const x=p.person;
 const evidence=/^https?:\/\//i.test(x.evidence||'')?'<a href="'+esc(x.evidence)+'" target="_blank" rel="noopener">Reference ↗</a>':esc(x.evidence||'Provisional · review needed');
 return '<small>'+esc([x.kind||'Unclassified',x.group_name||'',x.headquarters?'HQ · '+x.headquarters:'',x.origin?'Capital · '+x.origin:'Capital unknown',x.listing,x.strategy].filter(Boolean).join(' · '))+'</small><small>'+esc((x.aliases||[]).filter(a=>a!==p.key).join(' · '))+' '+evidence+'</small><button class="button" id="profile-edit" '+(directory?.editable?'':'disabled')+'>Edit profile</button>';
}
function aliasMatches(t,q){
 return (members.get(t.id)||[]).some(l=>{
  const p=profiles.get(l.investor_id);
  return p&&[p.name,p.group_name,l.vehicle,...(p.aliases||[])].some(s=>partyKey(s).includes(q));
 });
}
for(const id of ['rollup','valuation'])$(id).onchange=()=>{focusParty='';showInvestors();};
const reviewForm=$('master-form');
const pickOption=(id,label,selected)=>'<option value="'+esc(String(id))+'" '+(String(id)===String(selected)?'selected':'')+'>'+esc(label)+'</option>';
const peopleOptions=id=>[...profiles.values()].map(x=>pickOption(x.investor_id,x.name,id)).join('');
function openMaster(id){
 $('edit-mode').value=id?'profile':'side';
 $('review-msg').textContent='';
 renderReview(id);
 $('master-dialog').showModal();
}
$('review-open').onclick=()=>openMaster();
$('review-close').onclick=()=>$('master-dialog').close();
$('edit-mode').onchange=()=>renderReview($('person-id')?.value);
function renderReview(id){
 const mode=$('edit-mode').value,box=$('review-fields');
 reviewForm.elements.proof.value='';
 if(mode==='side'){
  box.innerHTML='<label>Show<select id="review-filter"><option value="all">All saved deals</option><option value="missing">Unresolved parties</option><option value="joint">Multiple participants</option><option value="kind">Unclassified investors</option><option value="origin">Missing capital origin</option></select></label><label>Deal and side<select id="review-side"></select></label><div id="side-content"></div>';
  $('review-filter').onchange=fillReviewSides;fillReviewSides();return;
 }
 box.innerHTML='<label>Investor<select id="person-id">'+peopleOptions(id)+'</select></label><div id="person-form"></div>';
 $('person-id').onchange=renderPerson;renderPerson();
}
function renderPerson(){
 const p=profiles.get(+$('person-id').value);
 if(!p)return;
 const merging=$('edit-mode').value==='merge';
 $('person-form').innerHTML=merging?'<label>Map all aliases and deals to<select id="merge-to" required><option value="">Choose canonical investor</option>'+peopleOptions()+'</select></label><p>All links will move to this investor. The destination profile is retained. For subsidiaries use Parent group instead.</p><label><input type="checkbox" required style="width:auto"> I have verified that both names refer to the same investor.</label>':
 '<div class="profile-fields">'+Object.entries({group_name:'Parent group',kind:'Investor type',headquarters:'Headquarters country',origin:'Capital origin country',listing:'Listing status',strategy:'Investment strategy'}).map(([k,v])=>'<label>'+v+'<input name="'+k+'" value="'+esc(p[k]||'')+'" list="values-'+k+'"><datalist id="values-'+k+'">'+sortedUnique([...profiles.values()].map(x=>x[k]).filter(Boolean)).map(v=>pickOption(v,v)).join('')+'</datalist></label>').join('')+'</div><p>Only set capital origin for an identified source of funds. Leave multi-client managers blank.</p>';
 reviewForm.elements.proof.value=merging?'':p.evidence||'';
}
let sideQueue=[];
function fillReviewSides(){
 const type=$('review-filter').value;
 sideQueue=data.records.flatMap(t=>['buyer','seller'].map(side=>({t,side,links:(members.get(t.id)||[]).filter(l=>l.side===side)}))).filter(({links})=>type==='all'||(type==='joint'?links.length>1:links.some(l=>type==='missing'?!l.investor_id:l.investor_id&&!profiles.get(l.investor_id)?.[type]&&!(type==='origin'&&l.capital_country))));
 $('review-side').innerHTML=sideQueue.map(({t,side},i)=>pickOption(i,t.asset+' · '+t.date+' · '+side+' · '+(t[side]||'Unknown'))).join('');
 $('review-side').onchange=renderSide;renderSide();
}
function renderSide(){
 const item=sideQueue[$('review-side').value];
 $('side-content').innerHTML='';reviewForm.elements.proof.value='';
 if(!item){$('side-content').textContent='No matching deals';return;}
 const {links,t,side}=item;
 $('side-content').innerHTML='<div>Recorded '+side+' · '+esc(t[side]||'Undisclosed')+'</div><label>Partnership or vehicle<input name="vehicle" value="'+esc(links[0]?.vehicle||'')+'"></label><datalist id="names">'+[...profiles.values()].map(x=>pickOption(x.name,x.name)).join('')+'</datalist><div id="participant-list"></div><button type="button" class="button" id="add-party">+ Participant</button><small>Share is the percentage of this side’s transaction price. Leave unknown shares and names blank. Managers and advisers receive no allocation.</small>';
 for(const l of links)addMember(l);
 $('add-party').onclick=()=>addMember({});
 reviewForm.elements.proof.value=links[0]?.proof||'';
}
function addMember(l){
 const el=document.createElement('div');el.className='member';
 el.innerHTML='<label>Investor<input list="names" value="'+esc(profiles.get(l.investor_id)?.name||'')+'"></label><label>Role<select>'+['Principal','Manager','Adviser'].map(v=>pickOption(v,v,l.role)).join('')+'</select></label><label>Share %<input type="number" min="0.000001" max="100" step="any" value="'+esc(String(l.allocation_pct??''))+'"></label><label>Capital country<input value="'+esc(l.capital_country||'')+'"></label><button aria-label="Remove participant" class="button" type="button">×</button>';
 el.querySelector('button').onclick=()=>el.remove();$('participant-list').append(el);
}
reviewForm.onsubmit=async e=>{
 e.preventDefault();
 const a=Object.fromEntries(new FormData(reviewForm));a.mode=$('edit-mode').value;
 if(a.mode==='side'){
  const q=sideQueue[$('review-side').value];if(!q)return;
  a.deal=q.t.id;a.side=q.side;
  a.rows=[...$('participant-list').children].map(el=>{
   const [name,role,pct,country]=[...el.querySelectorAll('input,select')].map(x=>x.value.trim());
   return {name,role,pct,country};
  });
  if(!a.rows.length||a.rows.some(x=>x.pct&&(!x.name||x.role!=='Principal'))||a.rows.reduce((v,x)=>v+Number(x.pct),0)>100.00000001){$('review-msg').textContent='Check the participants and ownership percentages.';return;}
 }else{a.id=$('person-id').value;if(a.mode==='merge')a.target=$('merge-to').value;}
 if(saving||!databaseReady)return;
 saving=true;$('review-save').disabled=true;
 try{
  const out=await workspace({method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,review:a})});
  if(!out.directory)throw Error('Workspace changed. Reload to see the latest review.');
  revision=out.revision;setDirectory(out.directory);$('master-dialog').close();refresh();message('Investor review saved.');
 }catch(err){$('review-msg').textContent=err.message;}
 finally{saving=false;$('review-save').disabled=false;}
};
