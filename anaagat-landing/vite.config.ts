import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { site } from './src/config/site';
import { en } from './src/i18n/en';
import { posterSvg } from './src/scene/poster.svg';
import { dotsSvg } from './src/ui/dots';
import { statsHtml } from './src/ui/stats';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const dict: Record<string, string | undefined> = en;
function t(key: string): string {
  const text = dict[key];
  if (text === undefined) throw new Error(`i18n: no English text for key "${key}"`);
  return esc(text);
}

// Runs before first paint, so nothing flashes or shifts later:
// - theme (saved choice, else the system setting) and saved language
// - "js": shows controls that need JavaScript
// - data-motion: the saved Motion toggle, else the system's reduced-motion setting
// - "intro": first visit this session, so the hero plays its opening
// - "has-story": the hero will pin and play the scroll story (home page, motion on, WebGL2 there)
// If the app script never arrives, intro and story are dropped after 4s and the plain page shows.
const BOOT = `<script>(function(){var d=document.documentElement,c=d.classList,n=navigator.connection,t,l,m,v;try{t=localStorage.getItem("theme");l=localStorage.getItem("lang");m=localStorage.getItem("motion");v=sessionStorage.getItem("seen")}catch(e){}if(/[?&]lang=hi/.test(location.search))l="hi";if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";d.dataset.theme=t;c.add("js");if(l==="hi")d.lang="hi";if(m!=="on"&&m!=="off")m=matchMedia("(prefers-reduced-motion: reduce)").matches?"off":"on";d.dataset.motion=m;if(m==="on"&&d.dataset.page==="home"){if(!v)c.add("intro");if(window.WebGL2RenderingContext&&!/[?&]tier=none/.test(location.search)&&!(n&&n.saveData&&/2g/.test(n.effectiveType)))c.add("has-story");setTimeout(function(){if(!("ready" in d.dataset))c.remove("intro","has-story")},4000)}})()</script>`;

// The header logo: one path in the sprite, drawn wherever <!--logo--> stands. "slice" anchored left
// lets CSS narrow the box to show only the A on small screens.
const LOGO = readFileSync(new URL('./public/brand/logo-horizontal.svg', import.meta.url), 'utf8');
const LOGO_BOX = /viewBox="([^"]+)"/.exec(LOGO)?.[1];
const LOGO_D = / d="([^"]+)"/.exec(LOGO)?.[1];
if (!LOGO_BOX || !LOGO_D) throw new Error('brand/logo-horizontal.svg: no viewBox or path');

const DAY = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function jsonLd(): string {
  const { days, open, close } = site.hours;
  const data = {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    name: site.name,
    url: site.url,
    telephone: site.phoneE164,
    address: {
      '@type': 'PostalAddress',
      streetAddress: site.address.street,
      addressLocality: site.address.locality,
      addressRegion: site.address.region,
      postalCode: site.address.postalCode,
      addressCountry: site.address.country,
    },
    openingHours: `${DAY[days[0] ?? 1]}-${DAY[days.at(-1) ?? 6]} ${open}-${close}`,
    areaServed: site.address.locality,
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

function lookup(path: string): unknown {
  let value: unknown = { site, year: new Date().getFullYear() };
  for (const part of path.split('.'))
    value = (value as Record<string, unknown> | undefined)?.[part];
  if (value === undefined) throw new Error(`html: nothing at {{${path}}}`);
  return value;
}

// Fills the HTML at build time so every page is complete without JavaScript:
// English text from en.ts, business data from site.ts. Rule for authors: an
// element with data-i18n holds text only, no child elements.
function staticContent(): Plugin {
  return {
    name: 'anaagat-static-content',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html
          .replace('<!--boot-->', BOOT)
          .replace('<!--logo-path-->', `<path id="logo" fill-rule="evenodd" d="${LOGO_D}" />`)
          .replace(
            /<!--logo-->/g,
            `<svg class="wordmark__logo" viewBox="${LOGO_BOX}" preserveAspectRatio="xMinYMid slice" aria-hidden="true" focusable="false"><use href="#logo" /></svg>`,
          )
          .replace('<!--jsonld-->', jsonLd())
          .replace('<!--poster-->', posterSvg())
          .replace('<!--stats-->', statsHtml('en'))
          .replace(/<!--dots:(\w+)(:still)?-->/g, (_, name: string, still?: string) =>
            dotsSvg(name, Boolean(still)),
          )
          .replace(
            /<(\w+)\b[^>]*\sdata-flag="(\w+)"[^>]*>[^<]*<\/\1>\s*/g,
            (el, _tag, flag: string) => ((site as Record<string, unknown>)[flag] ? el : ''),
          )
          .replace(/\{\{([\w.]+)\}\}/g, (_, path: string) => esc(String(lookup(path))))
          .replace(
            // "</span\n>" counts too: Prettier breaks closing tags like that inside inline text.
            /(<(\w+)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>)[^<]*(?=<\/\2\s*>)/g,
            (_, openTag: string, _tag, key: string) => openTag + t(key),
          )
          .replace(/\sdata-i18n-attr="([^"]+)"/g, (attr, pairs: string) => {
            const filled = pairs.split(',').map((pair) => {
              const [name, key] = pair.split(':');
              return ` ${name}="${t(key ?? '')}"`;
            });
            return attr + filled.join('');
          });
      },
    },
  };
}

export default defineConfig({
  plugins: [staticContent()],
  build: {
    target: 'es2022',
    // The lazy three.js chunk is about 535 kB (135 kB gzipped), inside its 170 kB gzip budget.
    chunkSizeWarningLimit: 600,
    sourcemap: false, // never ship source maps to the public site
    rollupOptions: { input: ['index.html', 'privacy.html', '404.html'] },
  },
});
