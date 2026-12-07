// Progressive enhancement for the newsletter and idea forms (contract: docs/api-contract.md).
// Without JS the forms post normally and the API redirects back. With JS they post with fetch,
// ask for JSON and show each state in the form's role="status" line, in Slovenian.
import { onPage } from '../lib/motion';
import { stickerBurst } from './stickers';

type Kind = 'newsletter' | 'idea';
type Tone = 'success' | 'error' | 'info';

const MESSAGES: Record<Kind, Record<string, [Tone, string]>> = {
  newsletter: {
    subscribed: ['success', 'Juhu, prijavljen_a si! Prvo pismo pride s prvimi novimi dogodki.'],
    already: ['info', 'Ta naslov je že na seznamu. Hvala, ker si z nami!'],
    invalid_email: ['error', 'Ta e-naslov ni videti pravilen. Preveri ga in poskusi znova.'],
  },
  idea: {
    ok: ['success', 'Hvala! Ideja je pri nas. Če si pustil_a e-naslov, se ti oglasimo.'],
    invalid_idea: ['error', 'Ideja naj ima od 10 do 2000 znakov.'],
    invalid_email: ['error', 'Ta e-naslov ni videti pravilen. Popravi ga ali ga pusti praznega.'],
    invalid_category: ['error', 'Izberi kategorijo s seznama.'],
  },
};
const COMMON: Record<string, [Tone, string]> = {
  rate_limited: ['error', 'Preveč poskusov naenkrat. Počakaj minuto in poskusi znova.'],
  server: ['error', 'Nekaj je šlo narobe pri nas. Poskusi kasneje ali piši na info@klub-kms.si.'],
  offline: ['error', 'Povezava ni uspela. Preveri internet in poskusi znova.'],
};
const SENDING: Record<Kind, string> = { newsletter: 'Prijavljam …', idea: 'Pošiljam …' };

function message(kind: Kind, key: string): [Tone, string] {
  return MESSAGES[kind][key] ?? COMMON[key] ?? COMMON.server;
}

function show(status: HTMLElement | null, [tone, text]: [Tone, string]) {
  if (!status) return;
  status.dataset.tone = tone;
  status.textContent = text;
}

function enhance(form: HTMLFormElement, kind: Kind) {
  const status = form.querySelector<HTMLElement>('[role="status"]');
  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
  const label = button?.querySelector('.btn-inner') ?? button;
  const idle = label?.textContent ?? '';

  const onSubmit = async (event: SubmitEvent) => {
    event.preventDefault();
    if (form.dataset.state === 'sending') return;
    form.dataset.state = 'sending';
    form.setAttribute('aria-busy', 'true');
    if (button) button.disabled = true;
    if (label) label.textContent = SENDING[kind];
    show(status, ['info', SENDING[kind]]);

    let result: [Tone, string];
    try {
      const body = Object.fromEntries(new FormData(form).entries());
      const res = await fetch(form.action, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; status?: string; error?: string };
      if (res.ok && data.ok) result = message(kind, kind === 'newsletter' ? (data.status ?? 'subscribed') : 'ok');
      else result = message(kind, data.error ?? (res.status === 429 ? 'rate_limited' : 'server'));
    } catch {
      // fetch only throws when the request never got an answer.
      result = message(kind, 'offline');
    }

    show(status, result);
    form.dataset.state = result[0];
    form.removeAttribute('aria-busy');
    if (button) button.disabled = false;
    if (label) label.textContent = idle;
    if (result[0] === 'success') {
      form.reset();
      stickerBurst(button ?? form);
    } else if (result[0] === 'error') {
      form.querySelector<HTMLElement>('input:not([type="hidden"]):not([name="website"]), textarea')?.focus();
    }
  };

  form.addEventListener('submit', onSubmit);
  form.dataset.enhanced = '';
  return () => {
    form.removeEventListener('submit', onSubmit);
    delete form.dataset.enhanced;
  };
}

/** After a no-JS post the API redirects back with ?prijava= or ?ideja=; show that result too. */
function showRedirectResult() {
  const params = new URLSearchParams(location.search);
  const pairs: [string, Kind, string][] = [
    ['prijava', 'newsletter', 'subscribed'],
    ['ideja', 'idea', 'ok'],
  ];
  for (const [param, kind, okKey] of pairs) {
    const value = params.get(param);
    if (!value) continue;
    const form = document.querySelector<HTMLFormElement>(kind === 'newsletter' ? '[data-newsletter]' : '[data-idea-form]');
    show(form?.querySelector('[role="status"]') ?? null, message(kind, value === 'ok' ? okKey : 'server'));
    params.delete(param);
    const query = params.toString();
    history.replaceState(history.state, '', location.pathname + (query ? `?${query}` : '') + location.hash);
  }
}

onPage(() => {
  const stops = [
    ...[...document.querySelectorAll<HTMLFormElement>('form[data-newsletter]')].map((f) => enhance(f, 'newsletter')),
    ...[...document.querySelectorAll<HTMLFormElement>('form[data-idea-form]')].map((f) => enhance(f, 'idea')),
  ];
  if (!stops.length) return;
  showRedirectResult();
  return () => stops.forEach((stop) => stop());
});
