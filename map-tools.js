// Geography uses [longitude, latitude] throughout.
const radians=Math.PI/180;
const coords=t=>[t.lng,t.lat];
function distance(a,b){
 const h=Math.sin((b[1]-a[1])*radians/2)**2+
  Math.cos(a[1]*radians)*Math.cos(b[1]*radians)*Math.sin((b[0]-a[0])*radians/2)**2;
 return 12742000*Math.asin(Math.sqrt(Math.min(1,h)));
}
function inside(point,ring){
 let hit=false;
 const [x,y]=point;
 for(let i=0,j=ring.length-1;i<ring.length;j=i++){
  const [a,b]=ring[i],[c,d]=ring[j];
  if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;
 }
 return hit;
}
function inFeature(point,polygons){
 return polygons.some(([shell,...holes])=>inside(point,shell)&&!holes.some(hole=>inside(point,hole)));
}
let spatial=null, drawing=null, boundaries=[], visibleShapes=[], lookupController;
function inSelection(t){
 if(!spatial)return true;
 if(!hasPoint(t))return false;
 if(spatial.center)return distance(spatial.center,coords(t))<=spatial.radius;
 return inFeature(coords(t),spatial.polygons);
}
function selectRegion(region){
 spatial=region;
 drawing=null;
 $('overlay').classList.remove('drawing');
 $('finish-shape').hidden=true;
 $('draw-shape').textContent='Draw area';
 $('radius').value=region?.radius||'';
 $('target-radius').value=region?.target?region.radius:'';
 $('clear-region').hidden=!region;
 drill=null;
 refresh({fit:!region});
}
function projectPoint(pt){
 if(!mapReady)return projection().point(pt);
 const p=map.project(pt);
 return [p.x,p.y];
}
function unprojectPoint(x,y){
 if(mapReady)return map.unproject([x,y]).toArray();
 const {w,h,scale}=projection();
 return [fallbackCenter[0]+(x-w/2)/scale,fallbackCenter[1]-(y-h/2)*.622/scale];
}
// A buffered convex hull is a footprint of mapped trades, independent of filters.
function footprint(points){
 const cloud=points.flatMap(([x,y])=>Array.from({length:10},(_,i)=>
  [x+.0024*Math.cos(i*Math.PI/5),y+.0015*Math.sin(i*Math.PI/5)]));
 cloud.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 function half(list){
  const hull=[];
  for(const p of list){
   while(hull.length>1){
    const a=hull.at(-2),b=hull.at(-1);
    if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break;
    hull.pop();
   }
   hull.push(p);
  }
  return hull.slice(0,-1);
 }
 return [...half(cloud),...half(cloud.reverse())];
}
function updateShapes(){
 const layer=$('outlines').value;
 const previous=$('shape-name').value;
 if(layer==='file')visibleShapes=boundaries;
 else{
  const groups=new Map();
  if(layer)for(const t of all()){
   if(!hasPoint(t)||(!showSamples&&t.sample)||!withinScope(t))continue;
   const name=layer==='area'?areaOf(t):marketOf(t);
   if(!groups.has(name))groups.set(name,[]);
   groups.get(name).push(coords(t));
  }
  visibleShapes=[...groups].map(([name,points])=>({name,polygons:[[footprint(points)]]}));
 }
 visibleShapes.sort((a,b)=>a.name.localeCompare(b.name));
 $('shape-name').replaceChildren(new Option('All outlines',''),...visibleShapes.map(s=>new Option(s.name,s.name)));
 if(visibleShapes.some(s=>s.name===previous))$('shape-name').value=previous;
 $('shape-name').hidden=!layer;
 $('shape-note').textContent=layer==='file'?'Imported boundaries · select a name to filter':layer?'Indicative footprints of mapped sales · select a name to filter by market label':'';
}
$('outlines').onchange=()=>{
 $('shape-name').value='';
 updateShapes();
 drawMarkers();
};
$('shape-name').onchange=()=>{
 const shape=visibleShapes.find(s=>s.name===$('shape-name').value);
 const layer=$('outlines').value;
 if(layer==='file')return selectRegion(shape?{label:shape.name,polygons:shape.polygons}:null);
 pick('greater-area',layer==='area'&&shape?[shape.name]:[]);
 geographyOptions();
 pick('submarket',layer==='market'&&shape?[shape.name]:[]);
 refresh({fit:true});
};
$('geo-file').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';
 if(!file)return;
 try{
  if(file.size>5000000)throw Error();
  const json=JSON.parse(await file.text());
  const features=json.type==='FeatureCollection'?json.features:[json];
  if(!features.length)throw Error();
  const next=features.map((f,i)=>{
   const g=f.geometry||f;
   const polygons=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[];
   if(!polygons.length||!polygons.every(poly=>poly.length&&poly.every(ring=>ring.length>=3&&ring.every(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x)<=180&&Math.abs(y)<=90))))throw Error();
   return {name:(i+1)+' · '+String(f.properties?.name||f.properties?.Name||f.properties?.market||'Polygon'),polygons};
  });
  boundaries=next;
  $('custom-layer').disabled=false;
  $('outlines').value='file';$('outlines').onchange();selectRegion(null);
 }catch{message('Choose a GeoJSON polygon or multipolygon in longitude and latitude, up to 5 MB.');}
};
function drawOverlay(points){
 const canvas=$('overlay'),w=canvas.clientWidth,h=canvas.clientHeight;
 const ratio=Math.min(devicePixelRatio,2);
 canvas.width=w*ratio;canvas.height=h*ratio;
 const ctx=canvas.getContext('2d');ctx.scale(ratio,ratio);
 if($('paint').value==='heat'){
  for(const t of points){
   const [x,y]=projectPoint(coords(t)),gradient=ctx.createRadialGradient(x,y,0,x,y,52);
   gradient.addColorStop(0,'#df4c22a0');gradient.addColorStop(.5,'#ffb4274d');gradient.addColorStop(1,'#fac33000');
   ctx.fillStyle=gradient;ctx.fillRect(x-52,y-52,104,104);
  }
 }
 function outline(polygons,color,fill){
  ctx.lineWidth=2;ctx.strokeStyle=color;ctx.fillStyle=fill;
  for(const poly of polygons){
   ctx.beginPath();
   for(const ring of poly){
    ring.forEach((pt,i)=>{const [x,y]=projectPoint(pt);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});
    ctx.closePath();
   }
   ctx.fill('evenodd');ctx.stroke();
  }
 }
 for(const shape of visibleShapes){
  if($('shape-name').value&&$('shape-name').value!==shape.name)continue;
  outline(shape.polygons,'#2358aeaa','#2968e018');
 }
 if(spatial?.center){
  const [x,y]=spatial.center;
  const circle=Array.from({length:80},(_,i)=>{
   const ang=i*Math.PI/40;
   return [x+Math.cos(ang)*spatial.radius/(111195*Math.cos(y*radians)),y+Math.sin(ang)*spatial.radius/111195];
  });
  outline([[circle]],'#1957c5','#2665db22');
  ctx.fillStyle='#152742';ctx.beginPath();ctx.arc(...projectPoint(spatial.center),6,0,7);ctx.fill();
 }else if(spatial)outline(spatial.polygons,'#1658b8','#2562c522');
 if(drawing){
  outline([[drawing]],'#1148ac','#1a69cf22');
  for(const p of drawing){ctx.beginPath();ctx.arc(...projectPoint(p),5,0,7);ctx.fillStyle='#16499a';ctx.fill();}
 }
}
$('draw-shape').onclick=()=>{
 if(drawing){selectRegion(spatial);return;}
 drawing=[];
 $('overlay').classList.add('drawing');
 $('draw-shape').textContent='Cancel drawing';
 $('finish-shape').hidden=false;
 $('finish-shape').disabled=true;
 message('Click at least three corners on the map, then select Apply area.');
};
$('overlay').onclick=e=>{
 if(!drawing)return;
 drawing.push(unprojectPoint(e.offsetX,e.offsetY));
 $('finish-shape').disabled=drawing.length<3;drawOverlay(filtered.filter(hasPoint));
};
$('finish-shape').onclick=()=>{if(drawing?.length>=3)selectRegion({label:'Drawn area',polygons:[[drawing]]});};
$('clear-region').onclick=()=>selectRegion(null);
function searchRadius(t,radius,target=false){
 if(!hasPoint(t)){message('Choose a mapped deal or locate the property first.');$('radius').value='';return;}
 selectRegion({center:coords(t),radius,target,label:radius+' m · '+t.asset});
 fitMap();
}
$('radius').onchange=e=>{
 const t=all().find(t=>t.id===selected);
 if(!e.target.value)return selectRegion(null);
 if(t)searchRadius(t,Number(e.target.value));
 else{message('Choose a mapped deal first.');e.target.value='';}
};
const scales={
 price:[t=>t.price,50000000,100000000,'£50m','£100m'],
 yield:[selectedYield,4.5,6,'4.5%','6%'],
 capital:[capital,800,1400,'£800','£1,400']
};
function paintPin(button,t){
 const scale=scales[$('paint').value];
 if(!scale)return;
 const [get,lo,hi]=scale,v=get(t);
 button.style.background=!Number.isFinite(v)?'#758297':v<lo?'#197965':v<hi?'#3067cc':'#aa4d17';
 button.title+=' · '+(scale===scales.yield?niy(v):shortPrice(v));
}
function renderPins(){
 if(!$('mapstage').clientWidth||active!=='market')return;
 const points=filtered.filter(hasPoint);
 drawOverlay(points);
 const mode=$('paint').value,scale=scales[mode];
 $('legend').textContent=scale?'Green < '+scale[3]+' · Blue '+scale[3]+' to < '+scale[4]+' · Amber ≥ '+scale[4]+' · Grey unknown':mode==='heat'?'Darker areas indicate more mapped transactions':'Green completed · Amber in progress · Size reflects price';
 const layer=$('pins');layer.replaceChildren();
 if(mode==='heat')return;
 const buckets=new Map();
 for(const t of points){
  const [x,y]=projectPoint(coords(t));
  if(x<0||x>layer.clientWidth||y<0||y>layer.clientHeight)continue;
  const key=$('cluster').checked&&t.id!==selected?[Math.floor(x/53),Math.floor(y/53)].join(':'):t.id;
  if(!buckets.has(key))buckets.set(key,[]);
  buckets.get(key).push({x,y,t});
 }
 for(const group of buckets.values()){
  const first=group[0],n=group.length;
  const b=n===1?marker(first.t):document.createElement('button');
  if(n===1)paintPin(b,first.t);
  else{
   b.className='pin bundle';b.textContent=n;b.title='Explore '+n+' sales';
   b.onclick=()=>{
    if(mapReady)map.easeTo({center:coords(first.t),zoom:Math.min(map.getZoom()+1.5,19)});
    else{fallbackCenter=coords(first.t);zoom(1);}
    if((mapReady&&map.getZoom()>=17)||(!mapReady&&fallbackZoom>=7))$('cluster').checked=false;
    drawMarkers();
   };
  }
  b.classList.add('fallback-pin');
  b.style.left=group.reduce((a,p)=>a+p.x,0)/n+'px';
  b.style.top=group.reduce((a,p)=>a+p.y,0)/n+'px';
  layer.append(b);
 }
}
$('paint').onchange=$('cluster').onchange=()=>drawMarkers();
async function locate(query,container,choose){
 lookupController?.abort();
 container.replaceChildren();
 if(!query.trim()){container.textContent='Enter an address first.';return;}
 const pair=query.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
 if(pair){
  const lat=Number(pair[1]),lng=Number(pair[2]);
  if(lat<51.28||lat>51.70||lng<-.52||lng>.34){container.textContent='Enter a London latitude, then longitude.';return;}
  choose(lng,lat);container.textContent='Using coordinates · '+lat+', '+lng;return;
 }
 const local=all().filter(t=>!t.sample&&hasPoint(t)&&[t.address,t.asset].some(s=>s?.toLowerCase()===query.trim().toLowerCase()));
 const add=(name,lng,lat)=>{
  const b=document.createElement('button');
  b.type='button';b.className='button';b.textContent=name;
  b.onclick=()=>{choose(lng,lat);container.textContent='Location selected · '+name;};
  container.append(b);
 };
 if(local.length){for(const t of local)add(t.asset+' · saved location',t.lng,t.lat);return;}
 const controller=lookupController=new AbortController();
 container.textContent='Finding London matches…';
 try{
  const response=await fetch('/api/locate?'+new URLSearchParams({q:query}),{signal:controller.signal});
  if(!response.ok)throw Error();
  const matches=await response.json();
  if(controller.signal.aborted)return;
  container.textContent=matches.length?'Choose a result from OpenStreetMap':'No match. Try a more specific street address or enter coordinates.';
  for(const m of matches)add(m.name,m.lng,m.lat);
 }catch{if(!controller.signal.aborted)container.textContent='Lookup unavailable. Enter coordinates or try again.';}
}
$('locate').onclick=()=>{
 const form=$('deal-form').elements;
 locate(form.address.value||form.asset.value,$('locations'),(lng,lat)=>{form.lng.value=lng;form.lat.value=lat;});
};
