import { site } from '../config/site';
import type { Dict } from '../i18n';
import { t } from './lang';

type Text = (key: keyof Dict) => string;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const fill = (template: string, vars: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (_, name: string) => vars[name] ?? '');

const minutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

// "6:30 PM" in English, "शाम 6:30" in Hindi: the dictionary holds the word order and the period words.
function clockText(total: number, text: Text): string {
  const h = Math.floor(total / 60);
  const period = text('status.periods').split(',')[h < 12 ? 0 : h < 16 ? 1 : h < 20 ? 2 : 3] ?? '';
  const time = `${h % 12 || 12}:${String(total % 60).padStart(2, '0')}`;
  return fill(text('status.time'), { t: time, p: period });
}

// Pure: the office clock is always read in the office's time zone, whatever the visitor's is.
export function openStatus(now: Date, text: Text, hours = site.hours) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: hours.tz,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';

  const day = WEEKDAYS.indexOf(part('weekday'));
  const clock = `${part('hour')}:${part('minute')}`;
  const nowMin = minutes(clock);
  const openMin = minutes(hours.open);
  const closeMin = minutes(hours.close);
  const open = hours.days.includes(day) && nowMin >= openMin && nowMin < closeMin;

  let detail: string;
  if (open) {
    detail = fill(text('status.closes'), { time: clockText(closeMin, text) });
  } else {
    // Today, if the office has not opened yet; otherwise the next working day.
    let next = day;
    if (!hours.days.includes(day) || nowMin >= openMin) {
      for (let i = 1; i <= 7; i++) {
        next = (day + i) % 7;
        if (hours.days.includes(next)) break;
      }
    }
    detail = fill(text('status.opens'), {
      day: text('status.days').split(',')[next] ?? '',
      time: clockText(openMin, text),
    });
  }

  const label = text(open ? 'status.open' : 'status.closed');
  return { open, clock, label, text: `${label} · ${detail}` };
}

export function initOpenStatus(): void {
  const badge = document.getElementById('status-badge');
  const line = document.getElementById('open-status');
  if (!badge && !line) return;

  const render = () => {
    const s = openStatus(new Date(), t);
    if (badge) {
      badge.textContent = `${t('status.city')} · ${s.clock} IST · ${s.label}`;
      badge.parentElement?.classList.toggle('is-open', s.open);
    }
    if (line) {
      line.textContent = s.text;
      line.classList.toggle('is-open', s.open);
      line.hidden = false;
    }
  };

  render();
  // Tick on the minute, so the clock never lags the real one.
  setTimeout(
    () => {
      render();
      setInterval(render, 60_000);
    },
    60_000 - (Date.now() % 60_000),
  );
  document.addEventListener('langchange', render);
}
