// Imports the latest 12 posts from content-pack/wp/posts.json into src/content/news/*.md.
// Run with `node scripts/import-news.mjs`. It overwrites the generated files.
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const OUT = `${root}src/content/news`;
const COUNT = 12;

const posts = JSON.parse(await readFile(`${root}content-pack/wp/posts.json`, 'utf8'));
posts.sort((a, b) => b.date.localeCompare(a.date));

const ENTITIES = { '&nbsp;': ' ', '&amp;': '&', '&#8211;': '–', '&#8212;': '—', '&#8222;': '„', '&#8220;': '“', '&#8221;': '”', '&#8230;': '…', '&raquo;': '»', '&laquo;': '«', '&quot;': '"', '&#039;': "'" };
const decode = (s) => s.replace(/&[#a-z0-9]+;/gi, (e) => ENTITIES[e] ?? e);

const slugify = (s) =>
  decode(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function htmlToMarkdown(html) {
  return decode(
    html
      .replace(/\r/g, '')
      .replace(/<br\s*\/?>\s*/g, '  \n')
      .replace(/<strong>\s*([\s\S]*?)\s*<\/strong>/g, (_, t) => (t.trim() ? `**${t.trim()}**` : ''))
      .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, '[$2]($1)')
      .replace(/<li>([\s\S]*?)<\/li>/g, '- $1\n')
      .replace(/<\/?(ul|ol)>/g, '\n')
      .replace(/<p[^>]*>([\s\S]*?)<\/p>/g, '$1\n\n')
      .replace(/<[^>]+>/g, ''),
  )
    .split('\n')
    .map((l) => l.replace(/^[ \t]+/, '').replace(/[ \t]+$/, (m) => (m.length >= 2 ? '  ' : '')))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function summarize(html) {
  const text = decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').replace(/\[…\]|\[&hellip;\]/g, '').trim();
  if (text.length <= 200) return text;
  return `${text.slice(0, 200).replace(/\s+\S*$/, '')} …`;
}

const yaml = (s) => JSON.stringify(s);

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
for (const post of posts.slice(0, COUNT)) {
  const title = decode(post.title.rendered);
  const slug = slugify(title);
  const md = `---
title: ${yaml(title)}
date: ${post.date_gmt}Z
summary: ${yaml(summarize(post.excerpt.rendered))}
sourceUrl: ${yaml(post.link)}
---

${htmlToMarkdown(post.content.rendered)}
`;
  await writeFile(`${OUT}/${slug}.md`, md);
  console.log(slug);
}
