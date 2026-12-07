import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { submitForm, type FormDatabase } from '../../lib/agents/forms';
export const prerender = false;
export const POST: APIRoute = ({ request }) => submitForm('newsletter',request,(env as unknown as { DB: FormDatabase }).DB);
