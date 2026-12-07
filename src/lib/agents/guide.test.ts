import { expect, it } from 'vitest';
import { agentPrompt, connectionGuides, feeds, guideMarkdown } from './guide';
it('asks for the next events without a calendar-month limit in both guide formats', () => {
  const prompt = 'Kateri so naslednji KMŠ dogodki in kako se včlanim?';
  expect(agentPrompt).toBe(prompt);
  expect(guideMarkdown('https://example.org')).toContain(prompt);
});

it('uses the same feed and connection content for humans and Markdown', () => {
  const base = 'https://example.org';
  const markdown = guideMarkdown(base);
  for(const feed of feeds) expect(markdown).toContain(base+feed.path);
  for(const guide of connectionGuides(base)) for(const step of guide.steps) expect(markdown).toContain(step);
  expect(markdown).toContain(agentPrompt);
  expect(markdown).not.toContain('workers.dev');
});
