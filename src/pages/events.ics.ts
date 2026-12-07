import type { APIRoute } from 'astro';
import { agentContent } from '../lib/agents/content';
import { calendar } from '../lib/agents/calendar';
export const GET: APIRoute = async ({ site }) => new Response(calendar((await agentContent(site!)).events), { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } });
