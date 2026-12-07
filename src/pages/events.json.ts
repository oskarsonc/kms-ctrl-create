import type { APIRoute } from 'astro';
import { agentContent } from '../lib/agents/content';
import { exampleNote } from '../lib/agents/model';
export const GET: APIRoute = async ({ site }) => Response.json({ note: exampleNote, timeZone: 'Europe/Ljubljana', events: (await agentContent(site!)).events });
