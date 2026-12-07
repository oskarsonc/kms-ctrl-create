import { expect, it } from 'vitest';
import { mcpResponse, nextEvents } from './mcp';
import type { AgentEvent } from './model';
const events = [
  {slug:'past',start:'2026-01-01T10:00:00Z',category:'kultura'},
  {slug:'future',start:'2027-01-01T10:00:00Z',category:'sport'},
  {slug:'ongoing',start:'2026-11-08T10:00:00Z',end:'2026-11-10T10:00:00Z',category:'kultura'},
] as AgentEvent[];
it('filters ended events, sorts, limits and filters categories', () => {
  const now = new Date('2026-11-09T10:00:00Z');
  expect(nextEvents(events,now).map(e => e.slug)).toEqual(['ongoing','future']);
  expect(nextEvents(events,now,'sport',1).map(e => e.slug)).toEqual(['future']);
});
it('rejects foreign origins and provides no SSE stream', async () => {
  const base = new URL('https://example.org');
  expect((await mcpResponse(new Request('https://example.org/mcp',{headers:{Origin:'https://bad.example'}}),base,{events:[],team:[]})).status).toBe(403);
  expect((await mcpResponse(new Request('https://example.org/mcp'),base,{events:[],team:[]})).status).toBe(405);
});

it('explains the POST endpoint and guide on unsupported methods, including SSE GET', async () => {
  for (const method of ['GET', 'PUT', 'DELETE']) {
    const response = await mcpResponse(new Request('https://example.org/mcp',{method,headers:{Accept:'text/event-stream'}}),new URL('https://example.org'),{events:[],team:[]});
    expect(response.status).toBe(405);
    expect(response.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(response.headers.get('allow')).toBe('POST, OPTIONS');
    const body = await response.text();
    expect(body).toContain('AI asistente');expect(body).toContain('AI assistants');
    expect(body).toContain('POST (Streamable HTTP)');expect(body).toContain('https://example.org/za-agente');
  }
});

it('supports browser inspectors and does not announce changing tool lists', async () => {
  for (const origin of ['http://localhost:6274','http://127.0.0.1:6274','https://playground.ai.cloudflare.com','https://claude.ai']) {
    const request = new Request('https://example.org/mcp',{method:'POST',headers:{Origin:origin,Accept:'application/json, text/event-stream','Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'test',version:'1'}}})});
    const response = await mcpResponse(request,new URL('https://example.org'),{events:[],team:[]});
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBe(origin);
    const data = await response.json() as any;
    expect(data.result.capabilities.tools.listChanged).toBe(false);
  }
});

it('gives Slovenian names next to ISO weekdays in office hours and next opening', async () => {
  const response = await mcpResponse(new Request('https://example.org/mcp',{method:'POST',headers:{Accept:'application/json, text/event-stream','Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'office_hours',arguments:{}}})}),new URL('https://example.org'),{events:[],team:[]});
  expect(response.status).toBe(200);
  const data = (await response.json() as any).result.structuredContent;
  expect(data.hours[0]).toMatchObject({days:[1,2,3,4],dayNames:['ponedeljek','torek','sreda','četrtek']});
  expect(data.hours[1]).toMatchObject({days:[5],dayNames:['petek']});
  expect(data.weekdayConvention).toBe('ISO 8601: 1 = ponedeljek, 7 = nedelja');
  if (data.openStatus.next) expect(data.openStatus.next.dayName).toBe(['','ponedeljek','torek','sreda','četrtek','petek','sobota','nedelja'][data.openStatus.next.day]);
});
