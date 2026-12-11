// 11/12 référencement (CONSIGNES_REFERENCEMENT_11-12) : fabrique les 3 pages d'accueil avec leur texte écrit en dur
// (pour Google, qui doit le lire sans JavaScript) : index.html (FR), en/index.html, es/index.html, + sitemap.xml et robots.txt.
// Sources : outils/modele_accueil.html, les textes T de site/vitrine.js, les niveaux de scenario/saint-genies/episode.json.
// Lancer depuis la racine du projet :  node outils/fabriquer_pages_langues.mjs
// ⚠ Le prix (10 €) est écrit en dur ci-dessous (titres, données JSON-LD) : s'il change dans l'admin, le changer ici et relancer.
import fs from 'node:fs';

const SITE = 'https://escape-game-dordogne.fr';
const PRIX = 10;
const DEPART = { lat: 44.99414, lon: 1.25383 }; // étape p0 de l'épisode (parking du lavoir)
const LANGUES = ['fr', 'en', 'es'];
const DOSSIER = { fr: '', en: 'en/', es: 'es/' };
const PRIX_TXT = { fr: '10,00 €', en: '€10.00', es: '10,00 €' };

const js = fs.readFileSync('site/vitrine.js', 'utf8');
const debut = js.indexOf('const T = {'), fin = js.indexOf('\n};\n', debut);
const T = new Function('return ' + js.slice(debut + 'const T = '.length, fin + 3))();
const ep = JSON.parse(fs.readFileSync('scenario/saint-genies/episode.json', 'utf8'));
const modele = fs.readFileSync('outils/modele_accueil.html', 'utf8');

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const TETE = {
  fr: {
    title: 'Escape game en plein air en Dordogne, près de Sarlat – Pétrocores',
    description: "Escape game en plein air à Saint-Geniès, près de Sarlat (Périgord Noir). Sur votre téléphone, en famille ou entre amis, toute l'année. En français, anglais, espagnol.",
    og: "Pétrocores — l'escape game en plein air de Saint-Geniès (Dordogne)", locale: 'fr_FR',
    nom: 'Pétrocores – escape game en plein air', publics: ['Familles', "Groupes d'amis"],
  },
  en: {
    title: 'Outdoor Escape Game in the Dordogne, near Sarlat – Pétrocores',
    description: 'Outdoor escape game in Saint-Geniès, near Sarlat (Périgord Noir, Dordogne). Played on your phone, with family or friends, all year round. Fully in English.',
    og: 'Pétrocores — the outdoor escape game of Saint-Geniès (Dordogne)', locale: 'en_GB',
    nom: 'Pétrocores – outdoor escape game', publics: ['Families', 'Groups of friends'],
  },
  es: {
    title: 'Escape game al aire libre en Dordoña, cerca de Sarlat – Pétrocores',
    description: 'Escape game al aire libre en Saint-Geniès, cerca de Sarlat (Périgord Negro, Dordoña). Con el móvil, en familia o con amigos, todo el año. Totalmente en español.',
    og: 'Pétrocores — el escape game al aire libre de Saint-Geniès (Dordoña)', locale: 'es_ES',
    nom: 'Pétrocores – escape game al aire libre', publics: ['Familias', 'Grupos de amigos'],
  },
};

const url = l => SITE + '/' + DOSSIER[l];

function tete(l) {
  const h = TETE[l];
  const ld = {
    '@context': 'https://schema.org',
    // TouristAttraction seul n'accepte ni offre ni email (c'est un « lieu ») : on le déclare aussi commerce local.
    '@type': ['TouristAttraction', 'LocalBusiness'],
    name: h.nom,
    description: h.description,
    url: url(l),
    email: 'contact@escape-game-dordogne.fr',
    priceRange: PRIX_TXT[l],
    image: [SITE + '/site/aymeric.jpg', SITE + '/scenario/saint-genies/photos/sg_chateau_place_1.jpg'],
    address: { '@type': 'PostalAddress', addressLocality: 'Saint-Geniès', postalCode: '24590', addressRegion: 'Dordogne', addressCountry: 'FR' },
    geo: { '@type': 'GeoCoordinates', latitude: DEPART.lat, longitude: DEPART.lon },
    isAccessibleForFree: false,
    availableLanguage: ['fr', 'en', 'es'],
    touristType: h.publics,
    makesOffer: { '@type': 'Offer', name: h.nom, price: PRIX.toFixed(2), priceCurrency: 'EUR', url: url(l), availability: 'https://schema.org/InStock' },
    parentOrganization: {
      '@type': 'Organization', name: 'DORDRONE', email: 'contact@escape-game-dordogne.fr',
      address: { '@type': 'PostalAddress', addressLocality: 'Saint-Geniès', postalCode: '24590', addressCountry: 'FR' },
    },
  };
  return [
    (l === 'fr' ? '' : '<base href="/">'),
    '<title>' + esc(h.title) + '</title>',
    '<meta name="description" content="' + esc(h.description) + '">',
    '<link rel="canonical" href="' + url(l) + '">',
    ...LANGUES.map(x => '<link rel="alternate" hreflang="' + x + '" href="' + url(x) + '">'),
    '<link rel="alternate" hreflang="x-default" href="' + url('fr') + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:title" content="' + esc(h.og) + '">',
    '<meta property="og:description" content="' + esc(h.description) + '">',
    '<meta property="og:url" content="' + url(l) + '">',
    '<meta property="og:image" content="' + SITE + '/site/aymeric.jpg">',
    '<meta property="og:locale" content="' + h.locale + '">',
    ...LANGUES.filter(x => x !== l).map(x => '<meta property="og:locale:alternate" content="' + TETE[x].locale + '">'),
    '<script type="application/ld+json">\n' + JSON.stringify(ld, null, 2).replace(/</g, '\\u003c') + '\n</script>',
  ].filter(Boolean).join('\n');
}

function page(l) {
  const t = k => { const v = T[k] && (T[k][l] ?? T[k].fr); if (v === undefined) throw new Error('texte manquant : ' + k); return v; };
  const vars = s => String(s).split('{PRIX}').join(PRIX_TXT[l]).split('{APPAREILS}').join('2');
  let h = modele.replace('{{LANG}}', l).replace('{{HEAD}}', tete(l));
  h = h.replace('{{LANGUES}}', LANGUES.map(x => '<a href="/' + DOSSIER[x] + '" hreflang="' + x + '" lang="' + x + '" data-lang="' + x + '"'
    + (x === l ? ' class="actif"' : '') + '>' + ['Français', 'English', 'Español'][LANGUES.indexOf(x)] + '</a>').join(''));
  // éléments vides [data-t] → leur texte
  h = h.replace(/(<(\w+)\b[^>]*\sdata-t="(\w+)"[^>]*>)(<\/\2>)/g, (m, ouv, tag, k, ferm) => ouv + esc(vars(t(k))) + ferm);
  h = h.replace(/(<(\w+)\b[^>]*\sdata-html="(\w+)"[^>]*>)(<\/\2>)/g, (m, ouv, tag, k, ferm) => ouv + t(k) + ferm);
  h = h.replace(/data-alt="(\w+)" alt=""/g, (m, k) => 'data-alt="' + k + '" alt="' + esc(t(k)) + '"');
  const remplir = (id, html) => { h = h.replace(new RegExp('(id="' + id + '"[^>]*>)(</)'), (m, a, b) => a + html + b); };
  remplir('comment', ['comment1', 'comment2', 'comment3'].map(k => '<li>' + esc(t(k)) + '</li>').join(''));
  remplir('infos', t('infos').map(s => '<li>' + esc(vars(s)) + '</li>').join(''));
  remplir('faq', t('faq').map(([q, r]) => '<dt>' + esc(q) + '</dt><dd>' + esc(r) + '</dd>').join(''));
  const n = ep.niveaux, L = o => (o && (o[l] || o.fr)) || '';
  remplir('quetes', ['ecuyer', 'chevalier', 'grandmaitre'].filter(k => n[k]).map(k =>
    '<div class="quete"><h3>' + esc(L(n[k].titre)) + '</h3><div class="sous">' + esc(L(n[k].sous)) + '</div><p>' + esc(L(n[k].desc)) + '</p></div>').join(''));
  if (/\{\{|data-t="\w+"[^>]*><\//.test(h)) throw new Error(l + ' : un texte est resté vide');
  return h;
}

for (const l of LANGUES) {
  if (DOSSIER[l]) fs.mkdirSync(DOSSIER[l], { recursive: true });
  fs.writeFileSync(DOSSIER[l] + 'index.html', page(l));
  console.log('écrit', DOSSIER[l] + 'index.html');
}

const jour = new Date().toISOString().slice(0, 10);
const alternatives = LANGUES.map(x => '    <xhtml:link rel="alternate" hreflang="' + x + '" href="' + url(x) + '"/>').join('\n')
  + '\n    <xhtml:link rel="alternate" hreflang="x-default" href="' + url('fr') + '"/>';
const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n'
  + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
  + LANGUES.map(l => '  <url>\n    <loc>' + url(l) + '</loc>\n    <lastmod>' + jour + '</lastmod>\n' + alternatives + '\n  </url>').join('\n') + '\n'
  + ['cgv.html', 'mentions.html'].map(p => '  <url>\n    <loc>' + SITE + '/' + p + '</loc>\n    <lastmod>' + jour + '</lastmod>\n  </url>').join('\n') + '\n'
  + '</urlset>\n';
fs.writeFileSync('sitemap.xml', sitemap);
fs.writeFileSync('robots.txt', 'User-agent: *\nDisallow: /merci.html\n\nSitemap: ' + SITE + '/sitemap.xml\n');
console.log('écrit sitemap.xml, robots.txt');
