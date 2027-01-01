// Genera la web en _sitio/ a partir de sitio/ y de cronicas/mesa-N.md. GitHub lo ejecuta en cada cambio.
// Uso: node generar.mjs [--prueba]   (--prueba permite generar sin la clave del formulario)
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = dirname(fileURLToPath(import.meta.url)), salida = join(raiz, '_sitio');
const config = JSON.parse(readFileSync(join(raiz, 'config.json'), 'utf8'));
const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const LEMA = 'Arrehúntate con ghente güena.';

if (!config.clave_formulario && !process.argv.includes('--prueba')) throw new Error('config.json: falta clave_formulario. Sin ella, nadie puede pedir mesa.');

const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const negrita = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

function leer(archivo) {
  const nombre = archivo.match(/^mesa-([1-9]\d*)\.md$/);
  if (!nombre) throw new Error(`${archivo}: el archivo tiene que llamarse mesa-7.md, con el número de la mesa`);
  const crudo = readFileSync(join(raiz, 'cronicas', archivo), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  if (crudo.includes('<!--')) throw new Error(`${archivo}: tiene notas entre <!-- y -->. Bórralas: este repositorio es público y se leerían`);
  const partes = crudo.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!partes) throw new Error(`${archivo}: falta la cabecera entre las dos líneas ---`);
  const datos = Object.fromEntries(partes[1].split('\n').map(l => l.match(/^(\w+):\s*(.*)$/)).filter(Boolean).map(m => [m[1], m[2].trim()]));
  const fecha = (datos.fecha ?? '').match(/^(\d{4})-(0[1-9]|1[0-2])(-\d{2})?$/);
  if (!fecha) throw new Error(`${archivo}: la fecha tiene que ser AAAA-MM o AAAA-MM-DD`);

  if (datos.lugar) throw new Error(`${archivo}: borra la línea "lugar". Los sitios son secretos y este repositorio es público`);

  const bloques = { texto: [], temas: [], asistentes: [] };
  let actual = 'texto';
  for (const linea of partes[2].split('\n')) {
    const l = linea.trim();
    if (/^\*\*Temas\*\*$/i.test(l)) actual = 'temas';
    else if (/^\*\*Asistentes que han dado permiso\*\*$/i.test(l)) actual = 'asistentes';
    else if (actual === 'texto') bloques.texto.push(l);
    else { const v = l.replace(/^[-*]\s*/, '').trim(); if (v) bloques[actual].push(v); }
  }
  const texto = bloques.texto.join('\n').trim();
  if (!texto || /^(Por escribir\.|Texto de la crónica\.)/m.test(texto)) throw new Error(`${archivo}: falta escribir la crónica`);
  if (bloques.temas.some(t => /^Tema \d+$/.test(t))) throw new Error(`${archivo}: quedan temas de la plantilla sin rellenar`);
  return {
    mesa: Number(nombre[1]),
    fecha: `${MESES[fecha[2] - 1]} ${fecha[1]}`,
    texto: texto.split(/\n{2,}/).map(p => p.replace(/\n/g, ' ')),
    temas: bloques.temas,
    asistentes: bloques.asistentes.map(a => {
      const m = a.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
      if (!m) return { nombre: a };
      if (m[1] === 'Nombre') throw new Error(`${archivo}: queda el asistente de la plantilla sin rellenar`);
      if (!m[2].startsWith('https://')) throw new Error(`${archivo}: el enlace de ${m[1]} tiene que empezar por https://`);
      return { nombre: m[1], enlace: m[2] };
    }),
  };
}

const cabeza = (titulo, descripcion, ruta) => `<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descripcion)}">
${config.salir_en_google && ruta ? `<link rel="canonical" href="${config.direccion}${ruta}">` : '<meta name="robots" content="noindex">'}
<link rel="icon" href="/img/icono-32.png" sizes="32x32"><link rel="apple-touch-icon" href="/img/icono-180.png">
<meta name="theme-color" content="#23261C">
<meta property="og:type" content="website"><meta property="og:locale" content="es_ES">
<meta property="og:title" content="${esc(titulo)}"><meta property="og:description" content="${esc(descripcion)}">
<meta property="og:url" content="${config.direccion}${ruta ?? '/'}"><meta property="og:image" content="${config.direccion}/img/compartir.jpg">
<meta name="twitter:card" content="summary_large_image">`;

// Lo que leen buscadores y agentes: una asociación de personas, no un bar. Dice lo mismo que la página a la vista.
const EN_LA_PAGINA = 'Serranito Sosieti es una sociedad secreta de gente senior de producto digital en Sevilla. Nos juntamos cada pocos meses alrededor de unos serranitos para hablar de ello.';
// En la página, "ello" remite al titular "Lo que no se cuenta en LinkedIn". Fuera de ella no hay titular, así que se dice entero.
const QUE_ES = EN_LA_PAGINA.replace('de ello.', 'de lo que no se cuenta en LinkedIn.');
const sosieti = { '@type': 'Organization', '@id': `${config.direccion}/#sosieti`, name: 'Serranito Sosieti', url: `${config.direccion}/`, logo: `${config.direccion}/img/icono-180.png`, description: QUE_ES, foundingDate: '2025', areaServed: 'Sevilla' };
const ficha = o => `\n<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...o }).replace(/</g, '\\u003c')}</script>`;

const cuerpo = c => c.texto.map(p => `<p>${negrita(p)}</p>`).join('');
const datos = c => (c.temas.length ? `<b>Temas</b><ul>${c.temas.map(t => `<li>${negrita(t)}</li>`).join('')}</ul>` : '')
  + (c.asistentes.length ? `<p style="margin-top:1em"><b>En la mesa:</b> ${c.asistentes.map(a => a.enlace ? `<a href="${esc(a.enlace)}">${esc(a.nombre)}</a>` : esc(a.nombre)).join(', ')}</p>` : '');
const cuando = c => `${esc(c.fecha)} · Sevilla`;

const interior = (cab, contenido) => `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${cab}
<link rel="preload" href="/fuentes/fraunces-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/estilos.css">
</head>
<body class="interior">
<header><div class="wrap"><a href="/"><span>Serranito Sosieti</span></a></div></header>
<main><div class="wrap">
${contenido}
</div></main>
<footer class="oscuro"><div class="wrap"><div class="linea"><span>Serranito Sosieti · Sevilla, desde 2025</span><span>Lo que se cuenta, se queda en la mesa.</span></div></div></footer>
</body>
</html>
`;

const comandas = readdirSync(join(raiz, 'cronicas')).filter(f => f.endsWith('.md') && f !== 'plantilla.md').map(leer).sort((a, b) => b.mesa - a.mesa);

rmSync(salida, { recursive: true, force: true });
cpSync(join(raiz, 'sitio'), salida, { recursive: true });
const escribir = (ruta, texto) => { mkdirSync(dirname(join(salida, ruta)), { recursive: true }); writeFileSync(join(salida, ruta), texto); };

const seccion = comandas.length ? `<section id="comandas">
  <div class="wrap">
    <h2 class="sec-titulo">Lo que quedó en la bandeja.</h2>
    <p class="txt">Contamos de qué se habló. Nunca quién dijo qué, ni dónde.</p>
    <div class="lista">
${comandas.map(c => `      <article class="ticket" id="mesa-${c.mesa}"><div><h3><a href="/mesas/${c.mesa}/">Mesa ${c.mesa}</a></h3><div class="meta">${cuando(c)}</div></div><div>${cuerpo(c)}</div><div class="meta">${datos(c)}</div></article>`).join('\n')}
    </div>
  </div>
</section>` : '<section id="comandas" hidden></section>';
const pagina = readFileSync(join(raiz, 'sitio', 'index.html'), 'utf8')
  .replace('{{CABEZA}}', () => cabeza('Serranito Sosieti', QUE_ES, '/') + ficha(sosieti))
  .replace('{{SOBREMESA}}', () => comandas.length ? '' : '<p class="frase">La mejor parte empieza cuando se acaba la comida.</p>')
  .replace('{{COMANDAS}}', () => seccion)
  .replace('{{CLAVE}}', () => esc(config.clave_formulario));
if (!pagina.includes(EN_LA_PAGINA)) throw new Error('sitio/index.html: ha cambiado la frase que explica qué es la Sosieti. Actualiza EN_LA_PAGINA en generar.mjs para que coincidan');
if (pagina.includes('{{')) throw new Error('sitio/index.html: queda un hueco {{…}} sin rellenar');
escribir('index.html', pagina);

for (const c of comandas) escribir(`mesas/${c.mesa}/index.html`, interior(
  cabeza(`Mesa ${c.mesa} · Serranito Sosieti`, `De qué se habló en la Mesa ${c.mesa}, ${c.fecha}.`, `/mesas/${c.mesa}/`)
    + ficha({ '@type': 'Article', headline: `Mesa ${c.mesa}`, description: `De qué se habló en la Mesa ${c.mesa}, ${c.fecha}.`, inLanguage: 'es', url: `${config.direccion}/mesas/${c.mesa}/`, author: sosieti }),
  `<h1>Mesa ${c.mesa}</h1>
<p class="meta">${cuando(c)}</p>
<div class="txt" style="margin-top:3em">${cuerpo(c)}${datos(c)}</div>
<p style="margin-top:3em"><a href="/#comandas">Todas las comandas</a></p>`));

escribir('404.html', interior(cabeza('Esta mesa no existe · Serranito Sosieti', LEMA, null),
  '<h1>Esta mesa no existe.</h1>\n<p>El bar tampoco, pero eso ya es otra historia.</p>\n<p><a href="/">Volver al principio</a></p>'));
if (config.salir_en_google) {
  escribir('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/', ...comandas.map(c => `/mesas/${c.mesa}/`)].map(r => `<url><loc>${config.direccion}${r}</loc></url>`).join('')}</urlset>\n`);
  escribir('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${config.direccion}/sitemap.xml\n`);
}
console.log(`Comandas: ${comandas.map(c => 'Mesa ' + c.mesa).join(', ') || 'ninguna'}.`);
