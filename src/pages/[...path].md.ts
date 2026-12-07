import type { APIRoute, GetStaticPaths } from 'astro';
import { agentContent } from '../lib/agents/content';
import { markdownDocument } from '../lib/agents/model';
export const getStaticPaths: GetStaticPaths = async () => (await agentContent(import.meta.env.SITE)).pages.map(page => ({ params: { path: page.path === '/' ? 'index' : page.path.slice(1) }, props: { page } }));
export const GET: APIRoute = ({ props, site }) => new Response(markdownDocument(props.page, site!), { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
