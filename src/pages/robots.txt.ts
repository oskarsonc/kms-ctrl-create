import type { APIRoute } from 'astro';
import { absolute } from '../lib/agents/model';
export const GET: APIRoute = ({ site }) => new Response([
  ...['*','GPTBot','OAI-SearchBot','ChatGPT-User','ClaudeBot','Claude-User','Claude-SearchBot','PerplexityBot','Google-Extended','Applebot-Extended'].map(bot => `User-agent: ${bot}\nAllow: /\n`),
  `Sitemap: ${absolute('/sitemap-index.xml',site!)}`,`# LLM content: ${absolute('/llms.txt',site!)}`,'',
].join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
