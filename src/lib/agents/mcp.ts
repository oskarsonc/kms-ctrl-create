import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { site } from '../../data/site';
import { CATEGORIES } from '../../data/taxonomy';
import { dayName, openStatus, TIME_ZONE } from '../hours';
import { absolute, exampleNote, joinSteps, type AgentEvent } from './model';
export function nextEvents(events: AgentEvent[], now: Date, category?: string, limit = 10) {
  return events.filter(e => new Date(e.end ?? e.start) >= now && (!category || e.category === category)).sort((a,b) => Date.parse(a.start)-Date.parse(b.start)).slice(0,limit);
}
export async function mcpResponse(request: Request, base: URL, content: {events: AgentEvent[]; team: unknown[]}) {
  const origin = request.headers.get('origin');
  // MCP 2025-11-25 requires Origin validation on all connections, with no public/read-only exception.
  // https://modelcontextprotocol.io/specification/2025-11-25/basic/transports#security-warning
  const allowed = new Set([base.origin,'https://claude.ai','https://chatgpt.com','https://chat.openai.com','http://localhost:6274','http://127.0.0.1:6274','https://playground.ai.cloudflare.com']);
  const url = new URL(request.url);
  if (['127.0.0.1','localhost','[::1]'].includes(url.hostname)) allowed.add(url.origin);
  if (origin && !allowed.has(origin)) return new Response('Forbidden',{status:403});
  const headers = { 'Access-Control-Allow-Origin': origin ?? base.origin, 'Access-Control-Allow-Methods':'POST, GET, OPTIONS', 'Access-Control-Allow-Headers':'Content-Type, Accept, MCP-Protocol-Version, MCP-Session-Id', 'Vary':'Origin' };
  if (request.method === 'OPTIONS') return new Response(null,{status:204,headers});
  if (request.method !== 'POST') return new Response(`MCP endpoint za AI asistente. Sprejema POST (Streamable HTTP). Navodila: ${absolute('/za-agente',base)}\nMCP endpoint for AI assistants. Use POST (Streamable HTTP). Guide: ${absolute('/za-agente',base)}\n`,{status:405,headers:{...headers,Allow:'POST, OPTIONS','Content-Type':'text/plain; charset=utf-8'}});
  const server = new McpServer({name:'kms',version:'1.0.0'},{instructions:`Podatki KMŠ. ${exampleNote} Orodja samo berejo podatke.`});
  const annotations = {readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
  const result = (data: Record<string, unknown>) => ({content:[{type:'text' as const,text:JSON.stringify(data)}],structuredContent:data});
  server.registerTool('next_events',{description:`Prihodnji dogodki KMŠ. ${exampleNote}`,inputSchema:{category:z.enum(CATEGORIES).optional(),limit:z.number().int().min(1).max(50).optional()},annotations},async ({category,limit}) => result({note:exampleNote,events:nextEvents(content.events,new Date(),category,limit),url:absolute('/dogodki',base)}));
  server.registerTool('event',{description:`Podrobnosti dogodka po oznaki slug. ${exampleNote}`,inputSchema:{slug:z.string().min(1).max(200)},annotations},async ({slug}) => {
    const event = content.events.find(e => e.slug === slug);
    return event ? result({event,note:exampleNote}) : {...result({error:'event_not_found',url:absolute('/dogodki',base)}),isError:true};
  });
  server.registerTool('office_hours',{description:'Trenutno stanje Pisarne in tedenski urnik v Ljubljanskem času.',inputSchema:{},annotations},async () => { const now=new Date(); const status=openStatus(site.hours,now); return result({openStatus:{...status,...(status.next&&{next:{...status.next,dayName:dayName(status.next.day)}})},hours:site.hours.map(h=>({...h,dayNames:h.days.map(dayName)})),weekdayConvention:'ISO 8601: 1 = ponedeljek, 7 = nedelja',timeZone:TIME_ZONE,checkedAt:now.toISOString(),url:absolute('/kje-smo',base)}); });
  server.registerTool('how_to_join',{description:'Pogoji, koraki in uradna prijavnica za članstvo.',inputSchema:{},annotations},async () => result({eligibility:site.eligibility,steps:joinSteps,joinUrl:site.joinUrl,url:absolute('/clanstvo',base)}));
  server.registerTool('team',{description:'Organi kluba ter imena in vloge članov ekipe.',inputSchema:{},annotations},async () => result({organs:content.team,url:absolute('/o-nas',base)}));
  // McpServer registers listChanged=true by default; this stateless tool list never changes.
  server.server.registerCapabilities({tools:{listChanged:false}});
  const transport = new WebStandardStreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true,maxRequestBodySize:16384});
  await server.connect(transport);
  try {
    const response = await transport.handleRequest(request);
    const merged = new Headers(response.headers); for (const [key,value] of Object.entries(headers)) merged.set(key,value);
    return new Response(response.body,{status:response.status,headers:merged});
  } finally { await server.close(); }
}
