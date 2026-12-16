const months='JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');
function stamp(s){
 const parts=s.trim().toUpperCase().split(/[ -]+/);
 const [day,month,year]=parts.length===2?['01',parts[1],parts[0]]:parts;
 const m=months.indexOf(month)+1;
 if(!m||!/^20\d\d$/.test(year)||!/^\d{1,2}$/.test(day))return '';
 return [year,String(m).padStart(2,'0'),day.padStart(2,'0')].join('-');
}
function point(date,value){
 const d=stamp(date);
 if(d&&d<=new Date().toISOString().slice(0,10)&&value?.trim()&&Number.isFinite(+value)&&Math.abs(+value)<100)return {date:d,value:+value};
}
export function bankRows(csv){
 const [header,...lines]=csv.replaceAll('"','').trim().split(/\r?\n/).map(l=>l.split(',').map(s=>s.trim()));
 return ['IUDBEDR','IUDMNPY'].map(code=>lines.map(row=>point(row[0],row[header.indexOf(code)])).filter(Boolean));
}
async function get(url){
 const res=await fetch(url,{signal:AbortSignal.timeout(8000),cf:{cacheTtl:14400}});
 if(!res.ok)throw Error();
 return res;
}
export async function indicators(){
 const url=new URL('https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp');
 url.search=new URLSearchParams({'csv.x':'yes',Datefrom:'01/Jan/'+(new Date().getUTCFullYear()-1),Dateto:'now',SeriesCodes:'IUDBEDR,IUDMNPY',CSVF:'TN',UsingCodes:'Y',VPD:'Y',VFD:'N'});
 const [bank,cpi]=await Promise.allSettled([
 get(url).then(r=>r.text()).then(bankRows),
 get('https://www.ons.gov.uk/economy/inflationandpriceindices/timeseries/d7g7/mm23/data').then(r=>r.json()).then(j=>j.months.map(m=>point(m.date,String(m.value))).filter(Boolean))
 ]);
 const observations=[...(bank.value||[[],[]]),cpi.value||[]].map(series=>series.sort((a,b)=>a.date.localeCompare(b.date)).slice(-1));
 return Response.json(observations,{headers:{'Cache-Control':'public, max-age=3600'}});
}
