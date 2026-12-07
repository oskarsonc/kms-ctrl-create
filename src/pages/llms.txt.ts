import type { APIRoute } from 'astro';
import { agentContent } from '../lib/agents/content';
import { llmsIndex } from '../lib/agents/model';
export const GET: APIRoute = async ({ site }) => new Response(llmsIndex((await agentContent(site!)).pages, site!), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
