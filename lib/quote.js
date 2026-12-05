// The quote form's fields, checked on the server by the same rules the page uses
// (anaagat-landing/src/ui/form.ts). Returns the cleaned enquiry, or null when it would not pass there.
const SERVICES = ['recruitment', 'staffing', 'deployment', 'payroll', 'compliance'];
const PHONE = /^(\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/;
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function parseQuote(b) {
  if (!b || typeof b !== 'object') return null;
  const q = {
    services: Array.isArray(b.services) ? SERVICES.filter((s) => b.services.includes(s)) : [],
    company: text(b.company, 120),
    name: text(b.name, 80),
    email: text(b.email, 120).toLowerCase(),
    phone: text(b.phone, 20),
    headcount: text(b.headcount, 20),
    industry: text(b.industry, 40),
    city: text(b.city, 80),
    message: text(b.message, 500),
    lang: b.lang === 'hi' ? 'hi' : 'en',
  };
  const ok = q.services.length && q.company && q.name && /^\S+@\S+\.\S+$/.test(q.email) && PHONE.test(q.phone) && b.consent === 'yes';
  return ok ? q : null;
}
