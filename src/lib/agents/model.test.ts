import { describe, expect, it } from 'vitest';
import { llmsIndex, markdownDocument, markdownPath } from './model';
describe('Markdown exports', () => {
  const page = { path: '/clanstvo', title: 'Članstvo', summary: 'Pogoji.', body: 'Č š ž.' };
  it('uses H1, summary and annotated absolute links', () => {
    const text = llmsIndex([page], 'https://example.org');
    expect(text).toMatch(/^# /); expect(text).toContain('\n> ');
    expect(text).toContain('- [Članstvo](https://example.org/clanstvo.md): Pogoji.');
  });
  it('maps the home page and preserves content', () => {
    expect(markdownPath('/')).toBe('/index.md');
    expect(markdownPath('/index.html')).toBe('/index.md');
    expect(markdownPath('/dogodki/example.html')).toBe('/dogodki/example.md');
    expect(markdownDocument(page,'https://example.org')).toContain('Č š ž.');
    expect(markdownDocument(page,'https://example.org')).toContain('https://example.org/clanstvo');
  });
});
