import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { en, pt, routes, CONTACT } from '../content.mjs';
import { KEYS, PRODUCT, DOCS, VERSION, PUBLIC_CSP, RELEASE_DATA, LEGACY_REDIRECTS } from '../constants.mjs';

const buildDir = new URL('../dist/', import.meta.url);
const read = path => readFileSync(new URL(path, buildDir), 'utf8');
const fileFor = route => route.slice(1) + 'index.html';
const ORIGIN = 'https://starlit.rrmtools.uk';
const allPages = () => Object.entries(routes).flatMap(([lang, r]) =>
  KEYS.map(key => ({ lang, key, route: r[key], html: read(fileFor(r[key])) })));
const productPages = () => allPages().filter(p => PRODUCT.includes(p.key));
const notFoundPages = () => ['404.html', 'pt/404.html'].map(file => ({ file, html: read(file) }));
const strip = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
// The only script a public page may load: the site's own, deferred, by URL.
const OWN_SCRIPT = /^<script src="\/assets\/site\.js\?v=[0-9a-f]{10}" defer><\/script>$/;
const scriptTags = html => [...html.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>|<script\b[^>]*>/gi)].map(m => m[0]);

test('TV installer is discoverable without advertising an unverified release', () => {
  const guide = 'https://github.com/starlit-tv/starlit-tv/releases';
  for (const lang of ['en', 'pt']) {
    const home = read(fileFor(routes[lang].home));
    const download = read(fileFor(routes[lang].download));
    assert.ok(home.includes('href="' + routes[lang].download + '#tv-installer"'), 'Home TV link on ' + lang);
    assert.match(home, /Samsung Tizen/);
    assert.match(home, /LG webOS/);
    assert.ok(download.includes('id="tv-installer"'), 'TV Installer section on ' + lang);
    assert.ok(download.includes('href="' + guide + '"'), 'Developer preview releases on ' + lang);
    assert.match(download, /Samsung Tizen/);
    assert.match(download, /LG webOS/);
    assert.match(download, /TV Installer/);
    assert.match(download, /Developer Mode|Modo de programador/);
    assert.match(download, /No stable TV download yet|Ainda sem transferência estável para TV/);
    assert.doesNotMatch(download, /href="[^"]*\.wgt"|href="[^"]*\.ipk"/, 'No unverified TV artifact link on ' + lang);
  }
});

test('Both localisations cover the home and download pages and the six policy pages', () => {
  assert.deepEqual(Object.keys(en), DOCS);
  assert.deepEqual(Object.keys(pt), DOCS);
  assert.deepEqual(Object.keys(routes.en), KEYS);
  assert.deepEqual(Object.keys(routes.pt), KEYS);
  for (const { lang, route, html } of allPages()) {
    assert.ok(existsSync(new URL(fileFor(route), buildDir)), 'Missing: ' + route);
    assert.match(html, new RegExp('<html lang="' + (lang === 'pt' ? 'pt-PT' : 'en') + '"'));
    assert.ok(html.includes(CONTACT), 'Wrong support email: ' + route);
    assert.ok(html.includes(`<link rel="canonical" href="${ORIGIN}${route}">`), 'Canonical: ' + route);
    assert.match(html, /\/assets\/starlit-logo\.png/);
    assert.doesNotMatch(html, /google-analytics|googletagmanager|<form\b/i);
    const scripts = scriptTags(html);
    assert.equal(scripts.length, 1, 'One script per page: ' + route);
    assert.match(scripts[0], OWN_SCRIPT, 'Only the site’s own deferred script: ' + route);
    assert.doesNotMatch(html, /cloudflaredomainrrm@gmail\.com/);
  }
});

test('The app entity describes the visible player, locales and stable download channels without script', () => {
  for (const { key, lang, html } of allPages()) {
    if (key !== 'home') {
      assert.doesNotMatch(html, /itemtype="https:\/\/schema\.org\/SoftwareApplication"/);
      continue;
    }
    const hero = html.match(/<section class="hero"[^>]*>[\s\S]*?<\/section>/)?.[0];
    assert.ok(hero?.includes(`itemtype="https://schema.org/SoftwareApplication" itemid="${ORIGIN}/#app"`));
    assert.match(hero, /itemprop="name" content="Starlit"/);
    assert.match(hero, /itemprop="isAccessibleForFree" content="true"/);
    assert.deepEqual([...hero.matchAll(/itemprop="operatingSystem" content="([^"]+)"/g)].map(m => m[1]), ['Windows', 'Linux', 'Android']);
    assert.ok(hero.includes(`itemprop="url" href="${ORIGIN}${routes[lang].home}"`));
    assert.ok(hero.includes(`itemprop="downloadUrl" href="${routes[lang].download}"`));
    assert.match(hero, /itemprop="description">[^<]*(No shows are included|Não inclui conteúdos)/);
    assert.doesNotMatch(hero, /aggregateRating|ratingValue|softwareVersion/);
  }
});

test('Every page declares its language alternates and social metadata', () => {
  for (const { key, html } of allPages()) {
    assert.ok(html.includes(`hreflang="en" href="${ORIGIN}${routes.en[key]}"`), 'hreflang en: ' + key);
    assert.ok(html.includes(`hreflang="pt-PT" href="${ORIGIN}${routes.pt[key]}"`), 'hreflang pt: ' + key);
    assert.ok(html.includes(`hreflang="x-default" href="${ORIGIN}${routes.en[key]}"`), 'x-default: ' + key);
    assert.match(html, /<title>[^<]{10,}<\/title>/);
    assert.match(html, /<meta name="description" content="[^"]{40,}">/);
    assert.match(html, /<meta property="og:image" content="https:\/\/starlit\.rrmtools\.uk\/assets\/og-image\.png">/);
    assert.match(html, /<meta name="viewport" content="width=device-width,initial-scale=1">/);
  }
  const titles = allPages().map(p => p.html.match(/<title>([^<]+)<\/title>/)[1]);
  assert.equal(new Set(titles).size, titles.length, 'Page titles must be unique');
});

test('The language switch points at the equivalent page in the other language', () => {
  for (const { lang, key, html } of allPages()) {
    const other = routes[lang === 'en' ? 'pt' : 'en'][key];
    const switches = [...html.matchAll(/<a class="lang-switch" href="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(switches, [other], 'Header language switch on ' + routes[lang][key]);
  }
});

test('The header points into the one-page home and marks the download page', () => {
  const sections = { en: ['/#features', '/#platforms', '/download/#whats-new'],
    pt: ['/pt/#funcionalidades', '/pt/#plataformas', '/pt/transferir/#novidades'] };
  for (const { lang, key, route, html } of allPages()) {
    const nav = html.slice(html.indexOf('<nav class="nav-main"'), html.indexOf('</nav>', html.indexOf('<nav class="nav-main"')));
    for (const href of sections[lang]) assert.ok(nav.includes(`href="${href}"`), `Header misses ${href} on ${route}`);
    const current = [...html.matchAll(/href="([^"]+)"[^>]*aria-current="page"/g)].map(m => m[1]);
    if (key === 'download') assert.ok(current.includes(route), 'No current link on ' + route);
  }
});

test('Old feature pages redirect to their section of the home page on Pages and the VPS', () => {
  const redirects = read('_redirects');
  const caddy = readFileSync(new URL('../deploy/vps/Caddyfile', import.meta.url), 'utf8');
  for (const [from, to] of LEGACY_REDIRECTS) {
    assert.ok(redirects.includes(`${from} ${to} 301
`), 'Pages redirect ' + from);
    assert.ok(redirects.includes(`${from.slice(0, -1)} ${to} 301
`), 'Pages redirect ' + from.slice(0, -1));
    assert.ok(caddy.includes(`redir ${from} ${to} 301`), 'VPS redirect ' + from);
    assert.ok(caddy.includes(`redir ${from.slice(0, -1)} ${to} 301`), 'VPS redirect ' + from.slice(0, -1));
    assert.ok(!existsSync(new URL(from.slice(1) + 'index.html', buildDir)), 'Retired page still built: ' + from);
    const [path, id] = to.split('#');
    assert.ok(read(fileFor(path)).includes(`id="${id}"`), `Redirect target #${id} missing on ${path}`);
  }
});

test('The home page animates with CSS only and honours reduced motion', () => {
  const css = read('assets/site.css');
  for (const lang of ['en', 'pt']) {
    const home = read(fileFor(routes[lang].home));
    assert.match(home, /<svg class="hero-svg"[^>]*role="img"/, 'Animated logo on ' + lang);
    assert.match(home, /#45D6EB[\s\S]*#3965D4[\s\S]*#B250EF/, 'Official mark colours on ' + lang);
    // Real app screens: every one sized (no layout shift), described, and
    // lazy below the fold; only the hero screen loads eagerly.
    const shots = [...home.matchAll(/<img class="shot-img[^"]*"[^>]*>/g)].map(m => m[0]);
    assert.ok(shots.length >= 9, 'Real screenshots on ' + lang);
    for (const img of shots) {
      assert.match(img, /src="\/assets\/shots\/[a-z-]+-\d+\.webp\?v=[0-9a-f]{10}"/, 'Screenshot source on ' + lang);
      assert.match(img, /width="\d+" height="\d+"/, 'Screenshot size on ' + lang);
      assert.match(img, /alt="[^"]{30,}"/, 'Screenshot description on ' + lang);
    }
    assert.equal(shots.filter(img => /fetchpriority="high"/.test(img)).length, 1, 'One eager hero screenshot on ' + lang);
    assert.equal(shots.filter(img => /loading="lazy"/.test(img)).length, shots.length - 1, 'Lazy screenshots on ' + lang);
  }
  // Every keyframe animation of the sky, hero and screens sits behind a
  // reduced-motion check, and the stars only move with transforms.
  const motionFree = css.replace(/@media \(prefers-reduced-motion: ?no-preference\)\{(?:[^{}]|\{[^{}]*\})*\}/g, '');
  for (const cls of ['.sky-l2', '.sky-l3', '.hm-line', '.hm-mark', '.get-orbit', '.hero-rise', '.shot-glow', '.gallery-track', '.scroll-progress']) {
    assert.doesNotMatch(motionFree, new RegExp(cls.replace('.', '\.') + '\{[^}]*animation:'), cls + ' animates without a reduced-motion guard');
  }
  // Without scroll-driven animation the gallery still reaches its last
  // screen: it scrolls sideways (swipe or trackpad).
  assert.match(css, /\.gallery-view\{[^}]*overflow-x:auto/, 'Gallery is swipeable without scroll-driven animation');
  assert.match(css, /@keyframes gallery-slide\{[^}]*\}to\{transform:translate3d\(calc\(100vw - 100%\)/, 'Gallery slides to its last screen');
  for (const frames of ['drift-384', 'drift-512']) {
    assert.match(css, new RegExp('@keyframes ' + frames + '\{to\{transform:translate3d'), frames);
  }
});

test('Product pages never advertise torrent or debrid sources', () => {
  // The legal pages still describe what the app does (privacy needs it);
  // the marketing pages and their screenshots stick to generic features.
  for (const { route, html } of productPages()) {
    assert.doesNotMatch(strip(html), /torrent|TorrServer|BitTorrent|debrid|Premiumize|TorBox|Real-Debrid|magnet/i, 'Source wording on ' + route);
  }
});

test('Public privacy pages disclose open registration, aggregate account metrics and deletion', () => {
  const enPrivacy = read('privacy/index.html');
  for (const required of ['Google sign-in', 'Google account identifier',
    'GDPR Article 6(1)(b)', 'legitimate interests',
    'BitTorrent', 'CNPD', 'support.starlit@rrmtools.uk',
    'Optional reliability diagnostics', 'Optional crash reports', 'Sentry',
    'GDPR Article 6(1)(a)', '30 days', 'Settings',
    'Operational account statistics', 'verified accounts']) {
    assert.ok(enPrivacy.includes(required), 'Missing privacy concept: ' + required);
  }
  const ptPrivacy = read('pt/privacidade/index.html');
  assert.match(ptPrivacy, /RGPD/);
  assert.match(ptPrivacy, /BitTorrent/);
  assert.match(ptPrivacy, /Diagnósticos de fiabilidade opcionais/);
  assert.match(ptPrivacy, /Estatísticas operacionais agregadas/);
  assert.match(ptPrivacy, /Artigo 6.º, n.º 1, alínea a\)/);
  assert.match(ptPrivacy, /30 dias/);
  assert.match(read('index.html'), /verify your email/i);
  assert.match(read('pt/index.html'), /Confirma o teu e-mail/i);
  for (const { key, html } of allPages()) {
    assert.doesNotMatch(html, /account approval|administrator must approve|approved account|owner approval|request account|approved by hand/i, key);
    assert.doesNotMatch(html, /aprovação de contas|contas aprovadas|administrador tem de aprovar|aprovadas manualmente|pedir conta/i, key);
  }
  assert.match(read('delete-account/index.html'), /Starlit account deletion/);
  assert.match(read('pt/apagar-conta/index.html'), /Eliminação de conta Starlit/);
});

test('Deletion and support shortcuts prefill the subjects the instructions require', () => {
  const mail = subject => 'mailto:' + CONTACT + '?subject=' + encodeURIComponent(subject);
  assert.ok(read('delete-account/index.html').includes(mail('Starlit account deletion')));
  assert.ok(read('delete-account/index.html').includes(mail('Starlit data access/export')));
  assert.ok(read('pt/apagar-conta/index.html').includes(mail('Eliminação de conta Starlit')));
  assert.ok(read('pt/apagar-conta/index.html').includes(mail('Acesso/exportação de dados Starlit')));
  assert.ok(read('contact/index.html').includes('href="mailto:' + CONTACT));
});

test('Policy pages keep their full text and gain section anchors', () => {
  for (const [lang, pagesForLang] of Object.entries({ en, pt })) for (const key of DOCS) {
    const built = read(fileFor(routes[lang][key]));
    const prose = built.slice(built.indexOf('<div class="prose">'), built.indexOf('<p class="doc-end">'));
    assert.ok(strip(prose).includes(strip(pagesForLang[key].html)), 'Policy text changed: ' + routes[lang][key]);
    const headings = [...pagesForLang[key].html.matchAll(/<h2>/g)].length;
    const anchored = [...prose.matchAll(/<h2 id="[a-z0-9-]+">/g)].length;
    assert.equal(anchored, headings, 'Unanchored section on ' + routes[lang][key]);
  }
});

test('Pages have one h1, unique ids and no inline styles the CSP would block', () => {
  for (const { route, html } of [...allPages(), ...notFoundPages().map(p => ({ route: p.file, html: p.html }))]) {
    assert.equal([...html.matchAll(/<h1\b/g)].length, 1, 'h1 count on ' + route);
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, 'Duplicate id on ' + route);
    assert.doesNotMatch(html, /\sstyle="/, 'Inline style on ' + route);
    assert.doesNotMatch(html, /<style\b/, 'Inline stylesheet on ' + route);
    assert.doesNotMatch(html, /\son[a-z]+="/i, 'Inline event handler on ' + route);
  }
});

test('Demos work without JavaScript: no buttons, and every input is a tab radio', () => {
  for (const { route, html } of productPages()) {
    assert.doesNotMatch(html, /<button\b|<select\b|<textarea\b/, 'Dead control on ' + route);
    const inputs = [...html.matchAll(/<input\b[^>]*>/g)].map(m => m[0]);
    for (const input of inputs) assert.match(input, /^<input type="radio" name="[a-z-]+"( checked)?>$/, `Unexpected input on ${route}: ${input}`);
    // Each radio group starts with exactly one tab selected and has one panel per tab.
    for (const set of html.split('<div class="tabset').slice(1)) {
      const group = set.slice(0, set.indexOf('<div class="tab-panels">'));
      const tabs = [...group.matchAll(/<label class="tab">/g)].length;
      assert.equal([...group.matchAll(/ checked>/g)].length, 1, 'Tab group without one selection on ' + route);
      assert.ok(tabs >= 2 && tabs <= 7, 'Tab count outside what site.css supports on ' + route);
      const panels = [...set.matchAll(/<div class="tab-panel( tab-start)?">/g)].length;
      assert.equal(panels, tabs, 'Panels and tabs differ on ' + route);
    }
  }
});

test('Feature status labels match the release notes', () => {
  for (const { route, html } of productPages()) {
    // Anything that presents Bluetooth or Google Cast as a status is labelled Beta.
    for (const block of html.match(/<tr>[\s\S]*?<\/tr>|<div class="cell">[\s\S]*?<\/div>\s*(?=<div class="cell">|<\/div>)|<article class="way[\s\S]*?<\/article>/g) ?? []) {
      if (/Bluetooth|Google Cast|Chromecast/.test(block) && /pill-/.test(block)) {
        assert.match(block, /pill-beta/, 'Bluetooth or Cast without a Beta label on ' + route + ': ' + strip(block).slice(0, 80));
      }
    }
    assert.doesNotMatch(strip(html), /every new session asks again|Every new session asks again/, 'Outdated pairing claim on ' + route);
  }
  const enHome = strip(read('index.html'));
  const ptHome = strip(read('pt/index.html'));
  assert.ok(enHome.includes('Linux x86_64') && enHome.includes('Available'), 'Home must show Linux as available');
  assert.ok(ptHome.includes('Linux x86_64') && ptHome.includes('Disponível'), 'Portuguese home must show Linux as available');
  assert.doesNotMatch(enHome, /iPhone, Mac and Linux|No public Linux builds/);
  assert.doesNotMatch(ptHome, /iPhone, Mac e Linux/);
});

test('Download buttons open the latest release and versions come from the release data', () => {
  assert.equal(VERSION, RELEASE_DATA.releases[0].version);
  for (const lang of ['en', 'pt']) {
    const html = read(fileFor(routes[lang].download));
    const channels = [...html.matchAll(/class="btn btn-lg btn-block[^"]*" href="([^"]+)"/g)].map(m => m[1]);
    const expected = name => `https://github.com/starlit-tv/starlit-${name}/releases/latest`;
    assert.deepEqual(channels, ['desktop', 'mobile', 'desktop'].map(expected), 'Release channels on ' + lang);
    const text = strip(html);
    assert.match(text, /Linux x86_64/, 'Linux download option on ' + lang);
    for (const format of ['.deb', '.rpm', '.AppImage', '.flatpak']) assert.ok(html.includes(format), 'Missing Linux format ' + format + ' on ' + lang);
    assert.doesNotMatch(text, /No Linux build is available|Não existe uma versão para Linux/, 'Outdated Linux unavailability on ' + lang);
    assert.ok(html.includes(VERSION), 'Version on ' + lang);
    assert.ok(html.includes('id="' + (lang === 'pt' ? 'novidades' : 'whats-new') + '"'));
    assert.match(html, new RegExp(`<body class="page-download" data-release="${VERSION.replace(/\./g, '\\.')}">`));
  }
  for (const { route, html } of allPages()) {
    for (const [tag, href] of html.matchAll(/<a\b[^>]*href="(https:\/\/github\.com\/[^"]+)"[^>]*>/g)) {
      assert.match(href, /^https:\/\/github\.com\/(Beelzebub2\/(?:nuvio-native|starlit)|NuvioMedia\/NuvioDesktop|starlit-tv\/starlit-(?:desktop|mobile|tv))(\/|$)/, 'Unexpected GitHub link on ' + route);
      assert.doesNotMatch(href, /\/releases\/download\//, 'Pinned download link on ' + route);
      // Links to one release's notes are fine in the changelog, never as a download.
      if (/\/releases\/tag\//.test(href)) assert.match(tag, /class="release-link"/, 'Pinned release link on ' + route);
    }
  }
});

test('The archive and shipping log preserve the all-in-one release history', () => {
  const [latest, ...older] = RELEASE_DATA.releases;
  for (const lang of ['en', 'pt']) {
    const download = read(fileFor(routes[lang].download));
    const news = download.slice(download.indexOf('id="' + (lang === 'pt' ? 'novidades' : 'whats-new') + '"'));
    for (const h of latest.highlights) assert.ok(news.includes(escapeHtml(h.title)), `Latest highlight on ${lang}: ${h.title}`);
    for (const r of older) {
      assert.ok(news.includes(`data-rel-field="version">${r.version}<`), `Older release ${r.version} on ${lang}`);
      assert.ok(news.includes(`href="${r.url}"`), `Notes link for ${r.version} on ${lang}`);
    }
    const home = read(fileFor(routes[lang].home));
    const log = home.slice(home.indexOf('<ol class="log-list"'), home.indexOf('</ol>', home.indexOf('<ol class="log-list"')));
    assert.deepEqual([...log.matchAll(/data-rel-field="version">([^<]+)</g)].map(m => m[1]),
      RELEASE_DATA.releases.slice(0, 3).map(r => r.version), 'Shipping log on ' + lang);
    assert.match(home, /Earlier all-in-one releases|Versões unificadas anteriores/);
    // Release notes are in English; Portuguese pages say so.
    if (lang === 'pt') {
      assert.match(news, /<div class="notes notes-3" lang="en"/);
      assert.match(download, /publicadas em inglês/);
    }
  }
  assert.deepEqual(JSON.parse(read('releases.json')), RELEASE_DATA, 'dist/releases.json is the build snapshot');
});

test('Every live-release slot site.js fills has a template and known fields', () => {
  const FIELDS = new Set(['version', 'date', 'url', 'headline', 'summary', 'brief', 'title', 'text']);
  const KEYS_REL = new Set(['version', 'date', 'url', 'headline', 'summary', 'windows-file', 'android-file']);
  for (const { route, html } of productPages()) {
    for (const [, key] of html.matchAll(/data-rel="([^"]+)"/g)) assert.ok(KEYS_REL.has(key), `Unknown data-rel ${key} on ${route}`);
    for (const [, key] of html.matchAll(/data-rel-field="([^"]+)"/g)) assert.ok(FIELDS.has(key), `Unknown field ${key} on ${route}`);
    for (const list of html.split('data-rel-list="').slice(1)) {
      assert.match(list, /^(releases|highlights)"/, 'Unknown list on ' + route);
      assert.match(list.slice(0, 400), /data-rel-item/, 'List without an item template on ' + route);
    }
  }
});

function escapeHtml(value) {
  return String(value).replace(/[&"<>]/g, c => ({ '&':'&amp;', '"':'&quot;', '<':'&lt;', '>':'&gt;' }[c]));
}

test('Unknown addresses get a real, unindexed not-found page in each language', () => {
  const [enPage, ptPage] = notFoundPages();
  assert.match(enPage.html, /<html lang="en"/);
  assert.match(ptPage.html, /<html lang="pt-PT"/);
  for (const { html } of [enPage, ptPage]) {
    assert.match(html, /<meta name="robots" content="noindex">/);
    assert.doesNotMatch(html, /rel="canonical"/);
  }
});

test('Logo is official, size-bounded and security headers forbid active tracking', () => {
  const logo = new URL('assets/starlit-logo.png', buildDir);
  assert.ok(existsSync(logo));
  assert.ok(statSync(logo).size < 1024 * 1024);
  assert.match(read('assets/starlit-mark.svg'), /#45D6EB[\s\S]*#3965D4[\s\S]*#B250EF/);
  const headers = read('_headers');
  assert.match(headers, /Strict-Transport-Security: max-age=31536000/);
  assert.doesNotMatch(headers, /Strict-Transport-Security:.*includeSubDomains/);
  assert.ok(headers.includes('  Content-Security-Policy: ' + PUBLIC_CSP + '\n'), 'Public CSP');
  assert.match(PUBLIC_CSP, /script-src 'self';/);
  assert.match(PUBLIC_CSP, /connect-src 'self';/);
  assert.doesNotMatch(PUBLIC_CSP, /unsafe-|https?:|data:|\*/);
  assert.match(headers, /form-action 'none'/);
  assert.match(headers, /font-src 'self'/);
  assert.match(headers, /frame-ancestors 'none'/);
  assert.match(headers, /no-transform/);
  assert.match(read('.well-known/security.txt'), /support\.starlit@rrmtools\.uk/);
  assert.match(read('robots.txt'), /Sitemap: https:\/\/starlit\.rrmtools\.uk/);
  for (const asset of ['assets/fonts/bricolage-grotesque-latin.woff2', 'assets/fonts/geist-latin.woff2',
    'assets/fonts/geist-mono-latin.woff2', 'assets/fonts/OFL-BricolageGrotesque.txt', 'assets/fonts/OFL-Geist.txt',
    'assets/fonts/OFL-GeistMono.txt', 'assets/og-image.png', 'apple-touch-icon.png', 'favicon.ico']) {
    assert.ok(existsSync(new URL(asset, buildDir)), 'Missing asset ' + asset);
  }
  const css = read('assets/site.css');
  assert.doesNotMatch(css, /url\((?!\/assets\/)/, 'Stylesheet must only load same-origin assets');
  assert.doesNotMatch(css, /@import/);
  for (const [, file] of css.matchAll(/url\(\/assets\/([^)?]+)/g)) {
    assert.ok(existsSync(new URL('assets/' + file, buildDir)), 'Stylesheet points at a missing file: ' + file);
  }
});

test('Every class the pages use for widths and artwork is defined in the stylesheet', () => {
  const css = read('assets/site.css');
  const used = new Set(allPages().flatMap(({ html }) => [...html.matchAll(/class="([^"]+)"/g)]
    .flatMap(m => m[1].split(' ')).filter(c => /^(w-\d+|art-[a-z])$/.test(c))));
  for (const cls of used) assert.ok(css.includes('.' + cls + '{'), 'Undefined class ' + cls);
});

test('Sitemap lists every localised page with its alternates', () => {
  const sitemap = read('sitemap.xml');
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  const expected = Object.values(routes).flatMap(r => KEYS.map(key => ORIGIN + r[key]));
  assert.deepEqual(locs.sort(), expected.sort());
  assert.equal([...sitemap.matchAll(/hreflang="x-default"/g)].length, expected.length);
  assert.doesNotMatch(sitemap, /404/);
});

test('All same-origin links, images and in-page anchors resolve', () => {
  const pagesToCheck = [...allPages().map(p => ({ route: p.route, html: p.html })),
    ...notFoundPages().map(p => ({ route: '/' + p.file, html: p.html }))];
  const byRoute = new Map(allPages().map(p => [p.route, p.html]));
  for (const { route, html } of pagesToCheck) {
    const refs = [...html.matchAll(/(?:href|src|srcset)="(\/[^"#?\s]*)/g)].map(m => m[1]);
    for (const ref of refs) {
      // /account?tab=... is mounted by the combined VPS release, not by the
      // standalone marketing build (which has no account app).
      if (ref === '/account') continue;
      const output = ref.endsWith('/') ? ref.slice(1) + 'index.html' : ref.slice(1);
      assert.ok(existsSync(new URL(output, buildDir)), 'Broken site link ' + ref + ' in ' + route);
    }
    for (const [, path, id] of html.matchAll(/href="(\/[^"#]*)?#([^"]+)"/g)) {
      const target = path ? byRoute.get(path) : html;
      assert.ok(target, 'Anchor to unknown page ' + path + ' in ' + route);
      assert.ok(target.includes(`id="${id}"`), `Missing anchor #${id} on ${path || route} (from ${route})`);
    }
  }
});

test('Standalone Pages build never advertises an account route it cannot serve', () => {
  assert.match(read('robots.txt'), /Disallow: \/account\n/);
  for (const { lang, html } of allPages()) {
    assert.doesNotMatch(html, /href="\/account\?tab=/);
    assert.doesNotMatch(html, /class="nav-account"/);
    assert.ok(scriptTags(html).every(tag => OWN_SCRIPT.test(tag)), 'Unexpected script');
  }
});
