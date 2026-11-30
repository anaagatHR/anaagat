import type { Dict } from '../i18n';
import { currentLang, t } from './lang';

// Nobody gets through three steps this fast; a script does.
const MIN_MS = 3000;

interface Rule {
  id: string; // the control (or group) the error belongs to; its message is #<id>-error
  step: number;
  key: keyof Dict;
  ok: () => boolean;
}

// Without JavaScript this is one long form with the browser's own validation.
// With it: three steps, inline errors, and a JSON POST to the endpoint in site.ts.
export function initForm(): void {
  const form = document.querySelector<HTMLFormElement>('#quote-form');
  if (!form) return;

  const $ = <T extends HTMLElement = HTMLElement>(selector: string): T =>
    form.querySelector<T>(selector)!;
  const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
  const value = (name: string) => field(name).value.trim();

  const steps = [...form.querySelectorAll<HTMLFieldSetElement>('.form__step')];
  const main = $('.form__body');
  const summary = $('#f-summary');
  const failure = $('#f-failure');
  const back = $<HTMLButtonElement>('[data-back]');
  const next = $<HTMLButtonElement>('[data-next]');
  const submit = $<HTMLButtonElement>('[type="submit"]');
  const submitLabel = $('[type="submit"] [data-i18n]');
  const phone = new RegExp(`^(?:${field('phone').pattern})$`);
  const started = performance.now();
  let step = 1;

  const rules: Rule[] = [
    {
      id: 'f-services',
      step: 1,
      key: 'e.services',
      ok: () => !!form.querySelector('[name="services"]:checked'),
    },
    { id: 'f-company', step: 2, key: 'e.company', ok: () => value('company') !== '' },
    { id: 'f-name', step: 3, key: 'e.name', ok: () => value('name') !== '' },
    { id: 'f-email', step: 3, key: 'e.email', ok: () => /^\S+@\S+\.\S+$/.test(value('email')) },
    { id: 'f-phone', step: 3, key: 'e.phone', ok: () => phone.test(value('phone')) },
    { id: 'f-consent', step: 3, key: 'e.consent', ok: () => field('consent').checked },
  ];

  function mark(rule: Rule, bad: boolean): void {
    const el = $(`#${rule.id}`);
    const error = $(`#${rule.id}-error`);
    error.hidden = !bad;
    el.closest('.field')?.classList.toggle('is-invalid', bad);
    if (el instanceof HTMLInputElement) {
      if (bad) el.setAttribute('aria-invalid', 'true');
      else el.removeAttribute('aria-invalid');
    }
    // A hidden element named in aria-describedby is still read out, so the id comes and goes.
    const ids = (el.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .filter((id) => id && id !== error.id);
    if (bad) ids.unshift(error.id);
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
    else el.removeAttribute('aria-describedby');
  }

  function showSummary(failed: Rule[]): void {
    summary.replaceChildren();
    if (!failed.length) return;
    const intro = document.createElement('p');
    intro.dataset.i18n = 'e.summary';
    intro.textContent = t('e.summary');
    const list = document.createElement('ul');
    for (const rule of failed) {
      const link = document.createElement('a');
      link.href = `#${rule.id}`;
      link.dataset.i18n = rule.key;
      link.textContent = t(rule.key);
      const item = document.createElement('li');
      item.append(link);
      list.append(item);
    }
    summary.append(intro, list);
  }

  function check(rulesToCheck: Rule[]): Rule[] {
    const failed = rulesToCheck.filter((rule) => !rule.ok());
    for (const rule of rulesToCheck) mark(rule, failed.includes(rule));
    showSummary(failed);
    return failed;
  }

  function go(n: number, focusHeading = true): void {
    step = n;
    form!.dataset.step = String(n);
    steps.forEach((fieldset, i) => (fieldset.hidden = i + 1 !== n));
    back.hidden = n === 1;
    next.hidden = n === steps.length;
    submit.hidden = n !== steps.length;
    $('#f-step-n').textContent = String(n);
    $('.form__bar').style.setProperty('--p', String(n / steps.length));
    if (focusHeading) steps[n - 1]?.querySelector<HTMLElement>('h3')?.focus();
  }

  function focusRule(rule: Rule): void {
    if (rule.step !== step) go(rule.step, false);
    const el = $(`#${rule.id}`);
    (el instanceof HTMLInputElement ? el : el.querySelector<HTMLElement>('input'))?.focus();
  }

  function done(): void {
    main.hidden = true;
    $('#f-success').hidden = false;
    $('#f-success-title').focus();
  }

  function setSubmitLabel(key: keyof Dict): void {
    submitLabel.dataset.i18n = key;
    submitLabel.textContent = t(key);
  }

  async function send(): Promise<void> {
    // Honeypot filled, or finished too fast: a script. It sees success; nothing is sent.
    if (field('website').value || performance.now() - started < MIN_MS) return done();

    const data = new FormData(form!);
    const body: Record<string, unknown> = { lang: currentLang() };
    for (const [name, entry] of data) if (typeof entry === 'string') body[name] = entry.trim();
    body.services = data.getAll('services');
    delete body.website;

    submit.disabled = true;
    setSubmitLabel('f.sending');
    failure.hidden = true;
    try {
      const endpoint = form!.dataset.endpoint;
      if (!endpoint) throw new Error('Quote form: no endpoint set in src/config/site.ts');
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`Quote form: endpoint answered ${res.status}`);
      done();
    } catch (error) {
      // The form stays as typed, so nothing is lost; the visitor can retry, call or WhatsApp.
      console.warn(error);
      failure.hidden = false;
    } finally {
      submit.disabled = false;
      setSubmitLabel('f.submit');
    }
  }

  next.addEventListener('click', () => {
    const failed = check(rules.filter((rule) => rule.step === step));
    if (failed[0]) focusRule(failed[0]);
    else go(step + 1);
  });

  back.addEventListener('click', () => {
    showSummary([]);
    go(step - 1);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    // Enter in a field on an earlier step means "next", not "send".
    if (step < steps.length) return next.click();
    const failed = check(rules);
    if (failed[0]) focusRule(failed[0]);
    else void send();
  });

  // An error clears as soon as its field is put right.
  form.addEventListener('input', () => {
    const shown = rules.filter((rule) => !$(`#${rule.id}-error`).hidden);
    if (shown.length) check(shown);
  });

  summary.addEventListener('click', (event) => {
    const id = (event.target as Element).closest('a')?.hash.slice(1);
    const rule = rules.find((r) => r.id === id);
    if (!rule) return;
    event.preventDefault();
    focusRule(rule);
  });

  const message = $<HTMLTextAreaElement>('#f-message');
  message.addEventListener('input', () => {
    $('#f-message-count').textContent = String(message.value.length);
  });

  form.noValidate = true;
  for (const fieldset of steps) fieldset.querySelector('h3')?.setAttribute('tabindex', '-1');
  go(1, false);
}
