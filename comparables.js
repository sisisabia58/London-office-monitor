const shortlist=new Set(),excluded=new Set();
let targetId='',targetLocation=null;
const targetFields=[
 ['asset','Target name'],['market','Submarket'],['price','Price (£)'],['nla','Area (sq ft)'],
 ['yield','Yield (%)'],['tenure','Tenure'],['grade','Grade'],['occupancy','Occupancy (%)'],['wault','WAULT (years)']
];
const isNumeric=k=>['price','nla','yield','occupancy','wault'].includes(k);
$('target-fields').innerHTML=targetFields.map(([k,name])=>`<label>${name}<input id="target-${k}" ${isNumeric(k)?'type="number" min="0" step="any"':'maxlength="200"'} ${k==='market'?'list="markets"':''} ${['yield','occupancy'].includes(k)?'max="100"':''}></label>`).join('');
function targetRecord(){
 const result={id:targetId,...targetLocation};
 for(const [k] of targetFields){
  const input=$('target-'+k),v=input.value.trim();
  result[k]=isNumeric(k)?(v&&input.validity.valid?Number(v):null):v;
 }
 return result;
}
function setTarget(t){
 lookupController?.abort();
 targetId=t?.id||'';
 targetLocation=t&&hasPoint(t)?{lat:t.lat,lng:t.lng}:null;
 $('target-address').value=t?.address||'';
 $('target-results').textContent=targetLocation?'Using the saved map pin':'';
 for(const [k] of targetFields)$('target-'+k).value=t?(k==='yield'?selectedYield(t):t[k])??'':'';
 if(t){shortlist.delete(t.id);excluded.delete(t.id);}
 $('subject').value=targetId;
 if(spatial?.target)selectRegion(null);else compare();
}
let lastBasis='';
function loadTargets(){
 if(lastBasis!==$('basis').value){
  lastBasis=$('basis').value;
  const original=all().find(t=>t.id===targetId);
  if(original)$('target-yield').value=selectedYield(original)??'';
 }
 const rows=all().filter(t=>showSamples||!t.sample).sort((a,b)=>a.asset.localeCompare(b.asset));
 $('subject').replaceChildren(new Option('Enter a new target',''),...rows.map(t=>new Option(t.asset+' · '+periodText(t),t.id)));
 if(targetId&&!rows.some(t=>t.id===targetId))setTarget(null);
 $('subject').value=targetId;
}
$('subject').onchange=()=>setTarget(all().find(t=>t.id===$('subject').value));
$('target-fields').oninput=()=>compare();
$('target-address').oninput=()=>{lookupController?.abort();targetLocation=null;$('target-results').replaceChildren();if(spatial?.target)selectRegion(null);else compare();};
$('find-target').onclick=()=>locate($('target-address').value,$('target-results'),(lng,lat)=>{targetLocation={lng,lat};if(spatial?.target)selectRegion(null);else compare();});
$('target-radius').onchange=()=>{
 const t=targetRecord();
 if(!$('target-radius').value){if(spatial?.target)selectRegion(null);return;}
 if(!hasPoint(t)){message('Locate the target first.');$('target-radius').value='';return;}
 searchRadius({...t,asset:t.asset||'Target'},Number($('target-radius').value),true);
};
const same=(a,b)=>a&&b&&a.trim().toLowerCase()===b.trim().toLowerCase();
function similarity(t,target){
 const reasons=[];
 let score=0;
 function add(weight,reason){score+=weight;reasons.push(reason);}
 const metres=hasPoint(target)&&hasPoint(t)?distance(coords(t),coords(target)):null;
 if(metres!=null&&metres<=3000)add(4/(1+metres/500),Math.round(metres)+' m');
 if(same(target.market,marketOf(t)))add(3,'Submarket');
 if(same(target.tenure,t.tenure))add(2,'Tenure');
 if(same(target.grade,t.grade))add(2,'Grade');
 for(const [key,label] of [['nla','Size'],['price','Price']]){
  if(t[key]>0&&target[key]>0){
   const ratio=Math.min(t[key],target[key])/Math.max(t[key],target[key]);
   if(ratio>=.65)add((key==='nla'?2:1)*ratio,label);
  }
 }
 return {t,score,reasons,metres};
}
function candidatesFor(target){
 return filtered.filter(t=>t.status==='Completed'&&t.id!==target.id)
  .map(t=>similarity(t,target)).sort((a,b)=>b.score-a.score||b.t.date.localeCompare(a.t.date));
}
const measures=[
 ['Price (£)',t=>t.price,fullPrice],
 ['Capital value (£/sq ft)',capital,fullPrice],
 ['Yield (%)',selectedYield,niy],
 ['Area (sq ft)',t=>t.nla,v=>formatNum.format(v)],
 ['Occupancy (%)',t=>t.occupancy,niy],
 ['WAULT (years)',t=>t.wault,v=>v.toFixed(1)]
];
function summaries(target,rows){
 return measures.map(([label,get,format])=>{
  const pairs=rows.filter(t=>Number.isFinite(get(t)));
  const values=pairs.map(get).sort((a,b)=>a-b);
  const n=values.length,m=Math.floor(n/2);
  const median=n?(values[m]+values[n-1-m])/2:null;
  const weighted=pairs.filter(t=>t.price>0);
  const total=weighted.reduce((v,t)=>v+t.price,0);
  const subject=label==='Yield (%)'?target.yield:get(target);
  const delta=Number.isFinite(subject)&&median!==null?subject-median:null;
  return {format,label,cells:[subject,median,delta,n?values.reduce((a,b)=>a+b,0)/n:null,
   total?weighted.reduce((v,t)=>v+t.price*get(t),0)/total:null,values[0],values.at(-1),n]};
 });
}
const headers=['Measure','Target','Median','Δ vs median','Mean','Price-weighted','Min','Max','Deals'];
function summaryTable(stats){
 const body=stats.map(({label,format,cells})=>{
  const values=cells.map((v,i)=>{
   if(!Number.isFinite(v))return '—';
   if(i===7)return v;
   if(i!==2)return format(v);
   const sign=v>0?'+':'';
   if(label==='Yield (%)')return sign+Math.round(v*100)+' bps';
   if(label==='Occupancy (%)')return sign+v.toFixed(2)+' pp';
   return sign+format(v);
  });
  return '<tr><th>'+label+'</th>'+values.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
 });
 return '<thead><tr>'+headers.map(v=>'<th>'+v+'</th>').join('')+'</tr></thead><tbody>'+body.join('')+'</tbody>';
}
function compMatrix(target,rows){
 const subject={...target,asset:target.asset||'Target'};
 const list=[subject,...rows];
 return [['Asset',...list.map(t=>t.asset)],['Period','Target',...rows.map(periodText)],
  ['Market',...list.map(t=>t.market)],['Tenure',...list.map(t=>t.tenure)],['Grade',...list.map(t=>t.grade)],
  ...measures.map(([name,get,format])=>[name,...list.map((t,i)=>{
   const v=!i&&name==='Yield (%)'?target.yield:get(t);
   return Number.isFinite(v)?format(v):'—';
  })]),['Yield basis','Target',...rows.map(t=>selectedYield(t)==null?'—':$('basis').value==='reported'||t.yield==null?'Reported':'NIY')]];
}
function compare(){
 if($('market').dataset.mode!=='compare')return;
 const target=targetRecord(),candidates=candidatesFor(target);
 const rows=candidates.map(x=>x.t).filter(t=>shortlist.has(t.id));
 $('comp-count').textContent=rows.length+' selected · '+candidates.length+' eligible · '+$('basis').selectedOptions[0].text;
 $('xlsx').disabled=!rows.length;
 $('bench').innerHTML=summaryTable(summaries(target,rows));
 $('matrix').innerHTML=compMatrix(target,rows).map(row=>'<tr>'+row.map((v,i)=>i?'<td>'+esc(v??'—')+'</td>':'<th>'+esc(v)+'</th>').join('')+'</tr>').join('');
 $('matches').innerHTML=candidates.map(({t,reasons,metres})=>{
  const id=esc(t.id),skip=excluded.has(t.id);
  return `<tr class="${skip?'muted-row':''}"><td><input type="checkbox" aria-label="Compare ${esc(t.asset)}" data-comparable="${id}" ${shortlist.has(t.id)?'checked':''} ${skip?'disabled':''}></td>
   <td><button data-preview="${id}">${esc(t.asset)}</button></td><td>${periodText(t)}</td><td>${esc(marketOf(t))}</td>
   <td>${metres==null?'—':formatNum.format(Math.round(metres))+' m'}</td><td>${fullPrice(t.price)}</td><td>${perFoot(t)}</td><td>${niy(selectedYield(t))}</td>
   <td>${esc(reasons.join(' · ')||'—')}</td><td><button data-skip="${id}">${skip?'Restore':'Exclude'}</button></td></tr>`;
 }).join('')||'<tr><td colspan="10">No other completed sales match these filters.</td></tr>';
}
function toggleComp(id,checked){
 if(checked){excluded.delete(id);shortlist.add(id);}else shortlist.delete(id);
 compare();
}
$('matches').onchange=e=>toggleComp(e.target.dataset.comparable,e.target.checked);
$('matches').onclick=e=>{
 const {skip,preview}=e.target.dataset;
 if(preview){selectDeal(preview,'table');openQuick();}
 if(skip){
  if(excluded.has(skip))excluded.delete(skip);
  else {excluded.add(skip);shortlist.delete(skip);}
  compare();
 }
};
$('best').onclick=()=>{
 const best=candidatesFor(targetRecord()).filter(x=>x.score>0&&!excluded.has(x.t.id)).slice(0,5);
 if(!best.length)return message('Enter a target market, size, price, grade, tenure or location with matching deals.');
 shortlist.clear();for(const {t} of best)shortlist.add(t.id);compare();
};
$('all-comps').onclick=()=>{
 for(const {t} of candidatesFor(targetRecord()))if(!excluded.has(t.id))shortlist.add(t.id);
 compare();
};
$('none').onclick=()=>{shortlist.clear();compare();};
$('xlsx').onclick=async()=>{
 const target=targetRecord(),rows=candidatesFor(target).map(x=>x.t).filter(t=>shortlist.has(t.id));
 if(!rows.length)return;
 try{
  const book=new ExcelJS.Workbook();
  function sheet(name,title,columns,values,widths){
   const ws=book.addWorksheet(name,{views:[{state:'frozen',xSplit:1,ySplit:3}]});
   ws.columns=columns.map((h,i)=>({width:widths[i]||21}));
   ws.mergeCells(1,1,1,columns.length);
   ws.getCell('A1').value=title;
   ws.mergeCells(2,1,2,columns.length);
   ws.getCell('A2').value=$('basis').selectedOptions[0].text+'  •  '+rows.length+' comparable sales  •  '+new Date().toISOString().slice(0,10);
   ws.addRow(columns);ws.addRows(values);
   ws.eachRow((row,n)=>{
    row.height=n===1?32:23;
    row.eachCell({includeEmpty:true},cell=>{
     cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:n===1?'FF122746':n===3?'FF2056AD':n%2?'FFF1F5FB':'FFFFFFFF'}};
     cell.font={name:'Calibri',size:n===1?15:11,bold:n===1||n===3,color:{argb:n===1||n===3?'FFFFFFFF':'FF172F4E'}};
     cell.alignment={vertical:'middle',indent:1};
     if(typeof cell.value==='number')cell.numFmt='#,##0.00';
    });
   });return ws;
  }
  const stats=summaries(target,rows);
  const summary=sheet('Benchmark','London Office Monitor  /  '+(target.asset||'Acquisition benchmark'),headers,
   stats.map(({label,cells})=>[label,...cells]),[32]);
  summary.getColumn(9).numFmt='0';
  summary.addRow(['Yield and occupancy differences are in percentage points. Weighted figures use disclosed sale prices.']);
  const [head,...matrix]=compMatrix(target,rows);
  sheet('Side by side','Selected properties',head,matrix,head.map(()=>34));
  const cols=['Asset','Period','Submarket','Price (£)','£/sq ft','NIY (%)','Reported (%)','Area (sq ft)','Tenure','Grade','Occupancy (%)','WAULT','Buyer','Seller','Source','Notes'];
  const ledger=sheet('Transactions','Comparable sales and sources',cols,rows.map(t=>[t.asset,periodText(t),marketOf(t),t.price,capital(t),t.yield,t.reported_yield,t.nla,t.tenure,t.grade,t.occupancy,t.wault,t.buyer,t.seller,t.source||t.source_name,t.data_note]),[48,19,25,22,18,15,17,17,20,12,18,13,35,35,65,60]);
  ledger.autoFilter='A3:P3';
  const blob=new Blob([await book.xlsx.writeBuffer()],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='London-comparables.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }catch{message('Excel export failed. Try a smaller selection.');}
};
