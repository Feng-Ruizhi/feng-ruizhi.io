'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const source = fs.readFileSync(path.join(process.cwd(), 'notes-data.js'), 'utf8');
const ids = new Set(JSON.parse(source.slice(source.indexOf('['), source.lastIndexOf(']')+1)).map(n => n.id));
const bucket = 'frz-note-readers-v1';
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const base = (process.env.SUPABASE_URL || '').replace(/\/+$/, '').replace(/\/rest\/v1$/, '') + '/storage/v1';
let ready, cached, expires = 0;
const recent = new Map();

async function storage(route, data, binary = false) {
  if (!key || !base.startsWith('https://')) throw Error('config');
  const r = await fetch(base + route, {
    method: data === undefined ? 'GET' : 'POST',
    headers: {apikey:key, Authorization:'Bearer '+key,
      'Content-Type':binary ? 'application/octet-stream' : 'application/json'},
    body: binary ? data : JSON.stringify(data), signal:AbortSignal.timeout(6000)
  });
  const value = await r.json();
  if (!r.ok) {
    const status = Number(value.statusCode || r.status);
    if (data && (status === 409 || /already exists/i.test(value.message || ''))) return null;
    throw Object.assign(Error('storage'), {status});
  }
  return value;
}
async function ensurePrivate() {
  let info;
  try { info = await storage('/bucket/'+bucket); }
  catch (e) {
    if (e.status !== 404) throw e;
    await storage('/bucket',{id:bucket,name:bucket,public:false});
    info = await storage('/bucket/'+bucket);
  }
  if (info.public !== false) throw Error('bucket');
}

// Each browser creates one immutable marker per note. Concurrent inserts cannot overwrite it.
async function counts() {
  const result = Object.fromEntries([...ids].map(id => [id,0]));
  const seen = new Set();
  for (let offset=0; ; offset+=500) {
    const page = await storage('/object/list/'+bucket, {prefix:'',limit:500,offset,sortBy:{column:'name',order:'asc'}});
    if (!Array.isArray(page)) throw Error('list');
    for (const {name} of page) {
      const id = name.split('.')[0];
      if (ids.has(id) && !seen.has(name)) { result[id]++; seen.add(name); }
    }
    if (page.length < 500) break;
  }
  return result;
}
module.exports = async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  const write = req.method === 'POST';
  if (!write && req.method !== 'GET') return res.status(405).end();
  try {
    let name;
    if (write) {
      if (!['https://fengruizhi.cc','https://www.fengruizhi.cc'].includes(req.headers.origin)
        || !/^application\/json\b/i.test(req.headers['content-type'] || '')) return res.status(403).end();
      const {id,token} = req.body || {};
      if (!ids.has(id) || typeof token !== 'string' || !/^[0-9a-f]{32}$/.test(token)) return res.status(400).end();
      const now = Date.now();
      const client = createHash('sha256').update(req.headers['x-vercel-forwarded-for'] || req.headers['x-forwarded-for'] || '').digest('hex');
      for (const [k,v] of recent) if (v.until <= now) recent.delete(k);
      const limit = recent.get(client) || {until:now+60000,n:0};
      recent.set(client,limit);
      if (++limit.n > 60) return res.status(429).end();
      name = id+'.'+createHash('sha256').update(id+':'+token).digest('hex');
    }
    await (ready ||= ensurePrivate().catch(e=>{ready=null;throw e;}));
    if (write) {
      await storage('/object/'+bucket+'/'+name, Buffer.from('1'), true);
      expires=0;
    }
    if (Date.now() >= expires) {
      cached = counts().catch(e=>{expires=0;throw e;});
      expires=Date.now()+30000;
    }
    const data = await cached;
    if (!write) res.setHeader('Cache-Control','public, max-age=0, s-maxage=30');
    return res.status(200).json(data);
  } catch { return res.status(503).json({error:'unavailable'}); }
};
