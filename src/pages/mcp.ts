import type { APIRoute } from 'astro';
import { agentContent } from '../lib/agents/content';
import { mcpResponse } from '../lib/agents/mcp';
export const prerender = false;
export const ALL: APIRoute = async ({ request, site }) => mcpResponse(request,site!,await agentContent(site!));
