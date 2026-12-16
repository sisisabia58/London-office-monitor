// View controls are local. The workspace format is unchanged.
const advancedKeys=['capital','median','weighted'];
function toggleMetrics(expand){
 $('market').classList.toggle('expanded-metrics',expand);
 $('advanced').textContent=expand?'Fewer metrics −':'More metrics +';
 $('advanced').setAttribute('aria-expanded',String(expand));
}
$('advanced').onclick=()=>{
 const expand=!$('market').classList.contains('expanded-metrics');
 if(!expand&&advancedKeys.includes(chartMetric))$('metrics').querySelector('[data-metric=volume]').click();
 toggleMetrics(expand);
};
function syncMetrics(rows){
 if(advancedKeys.includes(chartMetric))toggleMetrics(true);
 const n=rows.filter(t=>Number.isFinite(t.yield)).length,m=rows.filter(missing.other[1]).length;
 $('basis-counts').textContent=n+' explicit NIYs + '+m+' other yields = '+(n+m)+' disclosed across '+rows.length+' completions.';
}
const mobile=$('mobile-filters');
mobile.onclick=()=>{
 const open=mobile.closest('.toolbar').classList.toggle('open-filters');
 mobile.setAttribute('aria-expanded',String(open));
 mobile.textContent=open?'Close filters ×':'Search & filters ⌄';
};
const menu=$('data-menu');
document.addEventListener('click',e=>{
 if(!menu.contains(e.target)||e.target.closest('.actions'))menu.open=false;
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.open){menu.open=false;menu.querySelector('summary').focus();}});
function signal(label,count,total,action){
 const percent=total?Math.round(count*1000/total)/10:0;
 const tag=action?'button':'div';
 return '<'+tag+' class="signal" '+(action?'data-signal="'+action+'"':'')+'><span>'+esc(label)+(action?' ↗':'')+'</span><strong>'+(total?percent+'%':'—')+'</strong><small>'+count+' of '+total+'</small><i style="--fill:'+percent+'%"></i></'+tag+'>';
}
function showEvidence(rows){
 $('evidence-strip').innerHTML=[['Source linked','source'],['Verified','verification'],['Yield disclosed','yield'],['Mapped','map']].map(([title,k])=>signal(title,rows.filter(t=>!missing[k][1](t)).length,rows.length)).join('');
}
function investorCoverage(active){
 const strip=$('investor-strip');
 strip.hidden=!directory;
 if(!directory){$('mode-note').textContent='';return;}
 const links=t=>members.get(t.id)||[];
 const buyer=(t,fn)=>links(t).some(l=>l.side==='buyer'&&l.role==='Principal'&&profiles.has(l.investor_id)&&fn(profiles.get(l.investor_id),l));
 const items=[['Buyer identified','name',()=>true],['Buyer type','kind',p=>p.kind],['Capital origin','origin',(p,l)=>l.capital_country||p.origin],['Buyer allocation','allocated',(p,l)=>l.allocation_pct>0&&l.reviewed]];
 strip.innerHTML=items.map(([label,key,test])=>signal(label,active.filter(t=>buyer(t,test)).length,active.length,key==='allocated'?null:key)).join('');
 const select=$('valuation'),unavailable=[];
 for(const option of select.options){
  if(option.value==='participating')continue;
  const managed=option.value==='managed';
  option.disabled=!active.some(t=>links(t).some(l=>profiles.has(l.investor_id)&&(managed?l.role==='Manager'&&l.reviewed:l.role==='Principal'&&l.reviewed&&l.allocation_pct>0&&t.price>0)));
  if(option.disabled)unavailable.push(managed?'reviewed manager roles':'confirmed priced allocations');
 }
 if(select.selectedOptions[0]?.disabled)select.value='participating';
 $('mode-note').textContent='Coverage counts deals with at least one qualifying buyer, before investor search.'+(unavailable.length?' Unavailable in this selection — no '+unavailable.join(' or ')+'.':'');
}
$('investor-strip').onclick=e=>{
 const key=e.target.closest('[data-signal]')?.dataset.signal;
 if(!key)return;
 $('party-search').value='';$('rank-order').value='buyer';$('rollup').value=key;$('valuation').value='participating';focusParty='';showInvestors();$('party-scroll').scrollTop=0;
};
