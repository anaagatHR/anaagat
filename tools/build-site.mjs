// Builds site/, the folder Cloudflare Pages serves: public/ (blog, admin, shared files) with the
// built landing page (anaagat-landing/dist) on top as the home, privacy and 404 pages.
// The old public/index.html, privacy.html, 404.html and hi/index.html are no longer served.
import { cpSync, rmSync } from 'node:fs';

rmSync('site', { recursive: true, force: true });
cpSync('public', 'site', { recursive: true });
// The old Hindi home: /hi/ redirects to the new page in Hindi (public/_redirects).
rmSync('site/hi/index.html');
// robots.txt and sitemap.xml stay the site's own: they block /admin and list the blog.
cpSync('anaagat-landing/dist', 'site', {
  recursive: true,
  filter: (src) => !/(robots\.txt|sitemap\.xml)$/.test(src),
});
