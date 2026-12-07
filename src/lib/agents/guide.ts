import { absolute } from './model';
export const feeds = [
  { path: '/llms.txt', text: 'Kratek pregled kluba in povezave do vsebine.' },
  { path: '/llms-full.txt', text: 'Vse besedilo v enem dokumentu.' },
  { path: '/index.md', text: 'Domača stran v Markdownu. Druge strani imajo na koncu naslova .md.' },
  { path: '/events.json', text: 'Dogodki, kraji, cene in povezave v obliki JSON.' },
  { path: '/events.ics', text: 'Koledar vseh dogodkov za uvoz ali naročnino.' },
  { path: '/mcp', text: 'Pet orodij za dogodke, uradne ure, članstvo in ekipo. Samo branje.' },
];
export const agentPrompt = 'Kateri so naslednji KMŠ dogodki in kako se včlanim?';
export function connectionGuides(base: string | URL) {
  const url = absolute('/mcp',base);
  return [
    { title:'Claude', steps:[
      'Odpri »Customize → Connectors« in izberi »Add custom connector«.',
      `Vpiši ime KMŠ in naslov ${url}.`,
      'Izberi »No sign in« ter dodaj povezavo. V pogovoru jo vključi v meniju »Connectors«.',
    ], note:'V skupnem računu povezavo po potrebi doda skrbnik.', docs:'https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp', docsLabel:'Uradna navodila Claude' },
    { title:'ChatGPT', steps:[
      'Odpri Plugins (chatgpt.com/plugins), nato »+ → Add custom MCP server«.',
      `Vpiši ime KMŠ in naslov ${url}. Izberi »No authentication«.`,
      'Preglej nastavitve, ustvari in namesti vtičnik. V pogovoru ga izberi z @.',
    ], note:'Možnost dodajanja je odvisna od dovoljenj računa. Če je ni, asistentu pošlji povezavo do llms.txt.', docs:'https://developers.openai.com/api/docs/guides/custom-mcp-server', docsLabel:'Uradna navodila OpenAI' },
  ];
}
export function guideMarkdown(base: string | URL) {
  return `${feeds.map(f => `- [${f.path}](${absolute(f.path,base)}): ${f.text}`).join('\n')}\n\n${connectionGuides(base).map(g => `## ${g.title}\n\n${g.steps.map((s,i) => `${i+1}. ${s}`).join('\n')}\n\n${g.note}\n\n[${g.docsLabel}](${g.docs})`).join('\n\n')}\n\n## Primer vprašanja\n\n${agentPrompt}\n\nBrez povezave MCP najprej prilepi še ${absolute('/llms.txt',base)}.`;
}
