import {indicators} from "./macro.mjs";
import { handleDatabase } from './database.mjs';

const queries = [
  'London office property acquisition',
  'London office property disposal',
  'London office building investment sale',
  'UK REIT property acquisition disposal'
];

export function createWorker(html) {
  return {
    async fetch(request, env = {}) {
      const { pathname } = new URL(request.url);
      if (pathname === '/api/indicators' && request.method === 'GET') return indicators();
      if (pathname === '/api/locate' && request.method === 'GET') return locate(request);
      if (pathname === '/api/workspace') return handleDatabase(request, env);
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
      }
      if (pathname === '/' || pathname === '/index.html') {
        return new Response(request.method === 'HEAD' ? null : html, {
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff' }
        });
      }
      const match = /^\/api\/rss\/([0-3])$/.exec(pathname);
      if (!match) return new Response('Not found', { status: 404 });
      const source = new URL('https://news.google.com/rss/search');
      source.search = new URLSearchParams({q:queries[Number(match[1])],hl:'en-GB',gl:'GB',ceid:'GB:en'});
      try {
        const result = await fetch(source, {
          headers: { Accept: 'application/rss+xml, application/xml, text/xml' },
          redirect: 'error',
          signal: AbortSignal.timeout(7000),
          cf: { cacheTtl: 300 }
        });
        if (!result.ok) throw new Error('Upstream feed request failed');
        const xml = await result.text();
        if (!/^\s*(?:<\?xml[^>]*\?>\s*)?<rss(?:\s|>)/i.test(xml) || xml.length > 2_000_000) {
          throw new Error('Unexpected feed content');
        }
        return new Response(request.method === 'HEAD' ? null : xml, {
          headers: {'Content-Type':'application/rss+xml; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'private, max-age=300'}
        });
      } catch {
        return new Response('The RSS feed is temporarily unavailable.', { status: 502 });
      }
    }
  };
}

async function locate(request){
 const query=new URL(request.url).searchParams.get('q')?.trim();
 if(!query||query.length>250)return Response.json([],{status:400});
 const url=new URL('https://photon.komoot.io/api/');
 url.search=new URLSearchParams({q:query+', London',limit:'6',lang:'en',bbox:'-0.52,51.28,0.34,51.70'});
 try{
  const result=await fetch(url,{headers:{'User-Agent':'LondonOfficeMonitor/1.0 (private address lookup)'},signal:AbortSignal.timeout(6500)});
  if(!result.ok)throw Error();
  const {features}=await result.json();
  const matches=features.map(({geometry,properties:p})=>{
   const [lng,lat]=geometry.coordinates;
   return {lng,lat,name:[p.name,p.housenumber,p.street,p.district,p.postcode].filter(Boolean).join(' ')};
  }).filter(m=>m.name&&Number.isFinite(m.lng)&&Number.isFinite(m.lat)&&m.lat>=51.28&&m.lat<=51.70&&m.lng>=-.52&&m.lng<=.34);
  return Response.json(matches,{headers:{'Cache-Control':'private, max-age=3600'}});
 }catch{return Response.json([],{status:503});}
}
