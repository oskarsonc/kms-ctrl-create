import { CATEGORIES } from '../../data/taxonomy';
export interface FormDatabase { prepare(sql: string): { bind(...values: unknown[]): { run(): Promise<{ meta: { changes?: number } }> } } }
type Kind = 'newsletter' | 'ideas';
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const validEmail = (email: string) => email.length <= 254 && emailPattern.test(email);
// This small prototype uses isolate-local limits; use a Workers Rate Limiting binding for shared limits.
export class RateLimit {
  private buckets = new Map<string, { count: number; expires: number }>();
  constructor(private maximum = 5, private windowMs = 60_000) {}
  take(key: string, now = Date.now()) {
    for (const [k,b] of this.buckets) if (b.expires <= now) this.buckets.delete(k);
    const bucket = this.buckets.get(key) ?? { count: 0, expires: now + this.windowMs };
    if (bucket.count >= this.maximum) return false;
    if (!this.buckets.has(key) && this.buckets.size >= 10_000) this.buckets.delete(this.buckets.keys().next().value!);
    bucket.count++; this.buckets.set(key,bucket); return true;
  }
}
const limiter = new RateLimit();
let salt: string | undefined;
function clientNetwork(ip: string) {
  if (!ip.includes(':')) return ip;
  // URL canonicalizes compressed and IPv4-mapped IPv6 before we keep the first 64 bits.
  const address = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
  const [head, tail] = address.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const words = tail === undefined ? left : [...left, ...Array(8-left.length-right.length).fill('0'), ...right];
  return words.slice(0,4).map(word => parseInt(word,16).toString(16)).join(':')+'::/64';
}
async function requestKey(request: Request, kind: Kind) {
  salt ??= crypto.randomUUID();
  const ip = clientNetwork(request.headers.get('cf-connecting-ip') ?? 'local');
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${salt}:${ip}`));
  return `${kind}:${Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2,'0')).join('')}`;
}
async function fields(request: Request): Promise<Record<string, unknown>> {
  const reader = request.body?.getReader(); if (!reader) return {};
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > 16384) { await reader.cancel(); throw Error('body'); } chunks.push(value); }
  } finally { reader.releaseLock(); }
  const buffer = new Uint8Array(size); let offset = 0;
  for (const c of chunks) { buffer.set(c,offset); offset += c.length; }
  const text = new TextDecoder().decode(buffer);
  const type = request.headers.get('content-type')?.split(';')[0].trim();
  if (type === 'application/json') { const data = JSON.parse(text); if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('body'); return data; }
  if (type === 'application/x-www-form-urlencoded') return Object.fromEntries(new URLSearchParams(text));
  throw Error('body');
}
function reply(request: Request, kind: Kind, status: number, body: Record<string, unknown>) {
  if (request.headers.get('accept')?.includes('application/json')) return Response.json(body,{ status, headers: { 'Cache-Control':'no-store', ...(status === 429 ? { 'Retry-After':'60' } : {}) } });
  const source = new URL(request.url); let target = new URL(kind === 'newsletter' ? '/kje-smo' : '/priloznosti',source);
  try { const ref = new URL(request.headers.get('referer') ?? ''); if (ref.origin === source.origin) target = ref; } catch {}
  target.hash = `${kind === 'newsletter' ? 'prijava' : 'ideja'}-${body.ok ? 'ok' : 'napaka'}`; target.searchParams.set(kind === 'newsletter' ? 'prijava' : 'ideja',body.ok ? 'ok' : 'napaka');
  return new Response(null,{ status:303, headers:{ Location:target.href,'Cache-Control':'no-store' } });
}
export async function submitForm(kind: Kind, request: Request, db: FormDatabase, rate = limiter) {
  const send = (status: number, body: Record<string, unknown>) => reply(request,kind,status,body);
  const invalid = kind === 'newsletter' ? 'invalid_email' : 'invalid_idea';
  let data: Record<string, unknown>;
  try { data = await fields(request); } catch { return send(400,{ok:false,error:invalid}); }
  const success = kind === 'newsletter' ? {ok:true,status:'subscribed'} : {ok:true};
  if (typeof data.website === 'string' && data.website.length > 0) return send(200,success);
  if (!rate.take(await requestKey(request,kind))) return send(429,{ok:false,error:'rate_limited'});
  if (data.website !== undefined && typeof data.website !== 'string') return send(400,{ok:false,error:invalid});
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  if ((kind === 'newsletter' && !validEmail(email)) || (kind === 'ideas' && data.email !== undefined && (typeof data.email !== 'string' || (email && !validEmail(email))))) return send(400,{ok:false,error:'invalid_email'});
  const idea = typeof data.idea === 'string' ? data.idea.trim() : '';
  const category = typeof data.category === 'string' ? data.category.trim() : '';
  if (kind === 'ideas') {
    if ([...idea].length < 10 || [...idea].length > 2000 || (data.name !== undefined && typeof data.name !== 'string')) return send(400,{ok:false,error:'invalid_idea'});
    if ((data.category !== undefined && typeof data.category !== 'string') || (category && !CATEGORIES.includes(category as (typeof CATEGORIES)[number]))) return send(400,{ok:false,error:'invalid_category'});
  }
  try {
    const now = new Date().toISOString();
    if (kind === 'newsletter') {
      const result = await db.prepare('INSERT OR IGNORE INTO newsletter (email, created_at) VALUES (?, ?)').bind(email,now).run();
      return send(200,{ok:true,status:result.meta.changes ? 'subscribed' : 'already'});
    }
    await db.prepare('INSERT INTO ideas (idea, category, name, email, created_at) VALUES (?, ?, ?, ?, ?)').bind(idea,category || null,typeof data.name === 'string' ? data.name.trim() || null : null,email || null,now).run();
    return send(200,{ok:true});
  } catch {
    // Database error text can contain submitted values; log only the operation.
    console.error('D1 form write failed', {kind});
    return send(500,{ok:false,error:'server'});
  }
}
