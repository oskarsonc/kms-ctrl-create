import type { APIRoute } from 'astro';
import { agentContent } from '../lib/agents/content';
import { exampleNote, markdownDocument } from '../lib/agents/model';
export const GET: APIRoute = async ({ site }) => new Response(`${exampleNote}\n\n---\n\n${(await agentContent(site!)).pages.map(p => markdownDocument(p, site!, false)).join('\n---\n\n')}`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
