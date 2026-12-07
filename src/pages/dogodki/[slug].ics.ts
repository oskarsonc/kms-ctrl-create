import type { APIRoute, GetStaticPaths } from 'astro';
import { agentContent } from '../../lib/agents/content';
import { calendar } from '../../lib/agents/calendar';
export const getStaticPaths: GetStaticPaths = async () => (await agentContent(import.meta.env.SITE)).events.map(event => ({ params: { slug: event.slug }, props: { event } }));
export const GET: APIRoute = ({ props }) => new Response(calendar([props.event]), { headers: { 'Content-Type': 'text/calendar; charset=utf-8' } });
