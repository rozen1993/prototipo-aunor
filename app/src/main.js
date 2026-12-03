import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import inventario from 'inventario-fen';
import geometrias from 'trazos-fen';
import { crearCarta } from './carta.js';
import { abrirVideo, tieneVideo } from './video.js';
import { cantidad, eventos, filtrar, km, metros, numero, viaCorta } from './inventario.js';
import './style.css';

const $ = (id) => document.getElementById(id);
function el(tag, clase, texto) {
  const nodo = document.createElement(tag);
  if (clase) nodo.className = clase;
  if (texto !== undefined) nodo.textContent = texto;
  return nodo;
}
function boton(clase, texto, accion) {
  const b = el('button', clase, texto);
  b.type = 'button';
  b.onclick = accion;
  return b;
}
const sectores = [...inventario].sort((a, b) => a.n - b.n);
const vias = [...new Set(sectores.map(s => s.via))];
const conteos = new Map([...eventos.keys()].map(tipo => [tipo, sectores.filter(s => s.tipo === tipo).length]));
const tipos = new Set();
let seleccionado = null, visibles = sectores;
let enRecorrido = false, intervalo = null;
const carta = crearCarta(sectores, geometrias, elegir);
const botonesTab = [...document.querySelectorAll('[data-tab]')];
function irA(panel) {
  document.body.dataset.panel = panel;
  for (const b of botonesTab) {
    if (b.dataset.tab === panel) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
}
for (const b of botonesTab) b.onclick = () => irA(b.dataset.tab);
document.querySelector('.skip').onclick = () => { irA('sectores'); $('buscar').focus(); };
function tema(oscuro) {
  document.documentElement.classList.toggle('dark', oscuro);
  $('tema').title = oscuro ? 'Activar tema claro' : 'Activar tema oscuro';
  $('tema').setAttribute('aria-label', $('tema').title);
}
let preferido;
try { preferido = localStorage.getItem('fen-tema'); } catch { /* Almacenamiento opcional. */ }
tema(preferido === 'oscuro');
$('tema').onclick = () => {
  const oscuro = !document.documentElement.classList.contains('dark');
  tema(oscuro);
  try { localStorage.setItem('fen-tema', oscuro ? 'oscuro' : 'claro'); } catch { /* Solo en memoria. */ }
};
$('total').textContent = sectores.length;
$('longitud-total').append(cantidad(sectores.reduce((sum, s) => sum + s.len, 0)) + ' ', el('small', '', 'm'));

for (const [tipo, color] of eventos) {
  const label = el('label', 'check');
  const check = el('input');
  check.type = 'checkbox';
  check.value = tipo;
  check.onchange = () => {
    if (check.checked) tipos.add(tipo);
    else tipos.delete(tipo);
    actualizarBusqueda();
  };
  const swatch = el('i', 'muestra');
  swatch.style.background = color;
  label.append(check, swatch, el('span', '', tipo));
  $('checks').append(label);
}
function resetFiltros() {
  tipos.clear();
  $('buscar').value = '';
  for (const c of $('checks').querySelectorAll('input')) c.checked = false;
}
function pintarLista() {
  const caja = $('lista');
  caja.replaceChildren();
  for (const s of visibles) {
    const b = boton('sector-row', '', () => elegir(s.n));
    b.dataset.n = s.n;
    b.style.setProperty('--evento', eventos.get(s.tipo));
    if (s === seleccionado) b.setAttribute('aria-current', 'true');
    const datos = el('span', 'row-copy');
    datos.append(el('strong', '', s.sector), el('small', '', viaCorta(s.via)),
      el('span', 'mono', s.pi + ' – ' + s.pf));
    b.append(el('span', 'row-number', numero(s.n)), datos, el('span', 'chevron', '›'));
    caja.append(b);
  }
  $('list-count').textContent = visibles.length + ' / ' + sectores.length;
  const hayFiltro = Boolean(tipos.size || $('buscar').value);
  $('limpiar').hidden = !hayFiltro;
  $('filtros').querySelector('summary').textContent = tipos.size ? 'Tipos seleccionados · ' + tipos.size : 'Filtrar por evento';
  const m = metros($('buscar').value.trim().replace(/^km\s*/i, ''));
  let resultado = visibles.length + ' de ' + sectores.length + ' sectores';
  if (Number.isFinite(m) && visibles.length) {
    resultado = visibles.map(s => 'km ' + km(m) + ' · ' + s.sector + ' · ' + s.via).join(' / ');
  }
  $('resultados').textContent = resultado;
  $('resultados').className = Number.isFinite(m) && visibles.length ? 'match' : 'sr';
  if (!visibles.length) caja.append(el('p', 'empty', 'Ningún sector coincide. Prueba otra progresiva o quita los filtros.'));
}
$('lista').addEventListener('keydown', e => {
  const botones = [...$('lista').children];
  const i = botones.indexOf(e.target);
  if (i < 0) return;
  const destinos = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: botones.length - 1 };
  if (!Object.hasOwn(destinos, e.key)) return;
  e.preventDefault();
  botones[Math.max(0, Math.min(destinos[e.key], botones.length - 1))].focus();
});

// Extensión de cada regla. Evitamiento: 0+000 a 39+688 según la hoja «Notas»
// del Excel oficial. PE-1N: del km entero anterior al primer sector al km
// entero posterior al último. Ramal: desde 0+000 hasta el último sector.
const EXTENSION = { 'Vía de Evitamiento de Chimbote': [0, 39688] };
function extension(via, grupo) {
  if (EXTENSION[via]) return EXTENSION[via];
  const ini = Math.min(...grupo.map(s => metros(s.pi)));
  const fin = Math.max(...grupo.map(s => metros(s.pf)));
  return via.includes('PE-1N') ? [Math.floor(ini / 1000) * 1000, Math.ceil(fin / 1000) * 1000] : [0, fin];
}
function pintarReglas() {
  const reglas = $('reglas');
  reglas.replaceChildren();
  for (const via of vias) {
    const grupo = sectores.filter(s => s.via === via);
    const [min, max] = extension(via, grupo);
    const pos = (m) => (m - min) / (max - min) * 100;
    const fila = el('div', 'regla');
    const cab = el('div', 'regla-cab');
    cab.append(el('strong', '', viaCorta(via)), el('span', 'mono', km(min) + ' — ' + km(max)));
    const eje = el('div', 'eje');
    const numeros = el('div', 'regla-numeros');
    let ultimo = -99, nivel = 0;
    for (const s of grupo) {
      const a = metros(s.pi), b = metros(s.pf);
      const marca = el('i', 'segmento');
      marca.style.left = pos(a) + '%';
      marca.style.width = (pos(b) - pos(a)) + '%';
      marca.style.background = eventos.get(s.tipo);
      marca.classList.toggle('atenuado', !visibles.includes(s));
      marca.classList.toggle('seleccion', seleccionado === s);
      eje.append(marca);
      // Número del sector sobre su tramo; se escalona si choca con el anterior.
      const centro = pos((a + b) / 2);
      nivel = centro - ultimo < 2.2 ? (nivel + 1) % 2 : 0;
      ultimo = centro;
      const b2 = boton('regla-n', numero(s.n), () => elegir(s.n));
      b2.style.left = centro + '%';
      b2.style.bottom = nivel ? '13px' : '0';
      b2.title = 'N.° ' + s.n + ' · ' + s.sector + ' · ' + s.pi + ' – ' + s.pf;
      b2.classList.toggle('atenuado', !visibles.includes(s));
      if (seleccionado === s) b2.setAttribute('aria-current', 'true');
      numeros.append(b2);
    }
    fila.append(cab, numeros, eje);
    reglas.append(fila);
  }
}
function resumen() {
  const detalle = $('detail');
  $('detail-label').textContent = 'Resumen de la red';
  $('folio').textContent = 'RV / 04';
  const intro = el('div', 'intro');
  intro.append(el('p', 'kicker', 'INVENTARIO FEN'), el('h3', 'display', 'Tipos de evento'));
  const barra = el('div', 'barra-distribucion');
  barra.setAttribute('aria-hidden', 'true');
  const leyenda = el('div', 'leyenda');
  for (const [tipo, color] of eventos) {
    const franja = el('i');
    franja.style.cssText = 'background:' + color + ';flex:' + conteos.get(tipo);
    barra.append(franja);
    const b = boton('leyenda-row', '', () => {
      resetFiltros();
      tipos.add(tipo);
      for (const c of $('checks').querySelectorAll('input')) c.checked = c.value === tipo;
      actualizarBusqueda();
      irA('sectores');
    });
    const muestra = el('i', 'muestra');
    muestra.style.background = color;
    b.append(muestra, el('span', '', tipo), el('b', 'mono', numero(conteos.get(tipo))));
    leyenda.append(b);
  }
  intro.append(barra);
  detalle.replaceChildren(intro, leyenda, el('p', 'nota', 'Elige un sector en la carta o en el índice para abrir su ficha de campo.'));
}
function pintarFicha() {
  const s = seleccionado;
  if (!s) return resumen();
  $('detail-label').textContent = enRecorrido ? 'Recorrido de fichas' : 'Ficha de campo';
  $('folio').textContent = numero(s.n) + ' / ' + sectores.length;
  const cab = el('div', 'intro');
  cab.append(el('p', 'kicker', 'SECTOR N.° ' + numero(s.n)), el('h3', 'display sector-name', s.sector), el('p', 'via', s.via));
  const regla = el('div', 'regla-ficha');
  const cotas = el('div', 'cotas');
  cotas.append(el('span', '', '○ ' + s.pi), el('span', '', s.pf + ' □'));
  regla.append(cotas, el('span', 'graduacion'), el('div', 'medida', cantidad(s.len) + ' m'));
  const etiqueta = el('div', 'evento');
  const muestra = el('i', 'muestra');
  muestra.style.background = eventos.get(s.tipo);
  etiqueta.append(muestra, el('b', '', s.tipo));
  const detalles = el('div', 'observaciones');
  for (const [titulo, texto] of [['Qué podría pasar', s.que], ['Qué registrar en el video', s.reg]]) {
    detalles.append(el('h4', '', titulo), el('p', '', texto || 'Pendiente'));
  }
  const ver = boton('action ver-mapa', 'Ver sector en la carta', () => { irA('mapa'); carta.abrirSector(s); });
  const video = tieneVideo(s.n)
    ? boton('action ver-video', '▷ Ver el video 360° de este sector', () => verVideo(s))
    : el('p', 'nota', 'Video del sector: pendiente.');
  $('detail').replaceChildren(cab, regla, etiqueta, detalles, video, ver);
  $('detail').scrollTop = 0;
}
function pintar() {
  pintarLista();
  pintarReglas();
  pintarFicha();
  carta.dibujar(visibles, seleccionado?.n ?? null);
}
function elegir(n, desdeRecorrido = false) {
  const focoLista = $('lista').contains(document.activeElement);
  if (!desdeRecorrido) detener();
  seleccionado = sectores.find(s => s.n === n);
  pintar();
  irA('ficha');
  carta.abrirSector(seleccionado);
  if (focoLista) {
    if (matchMedia('(max-width: 839px)').matches) document.querySelector('[data-tab="ficha"]').focus();
    else $('lista').querySelector('[aria-current]').focus({ preventScroll: true });
  }
  if (desdeRecorrido) {
    $('prev').disabled = n === sectores[0].n;
    $('next').textContent = n === sectores.at(-1).n ? 'Finalizar' : 'Siguiente';
    $('lista').querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }
}
function actualizarBusqueda() {
  detener();
  visibles = filtrar(sectores, $('buscar').value, tipos);
  if (!visibles.includes(seleccionado)) seleccionado = null;
  pintar();
  if (!seleccionado) carta.toda();
}
$('buscar').oninput = actualizarBusqueda;
$('limpiar').onclick = () => { resetFiltros(); actualizarBusqueda(); $('buscar').focus(); };
$('encuadrar').onclick = () => {
  seleccionado = null;
  resetFiltros();
  actualizarBusqueda();
  irA('mapa');
};
function pausar() {
  clearInterval(intervalo);
  intervalo = null;
  $('play-tour').textContent = 'Continuar';
}
function detener() {
  pausar();
  enRecorrido = false;
  $('recorrido').setAttribute('aria-pressed', 'false');
  $('recorrido').textContent = 'Recorrido';
  $('tour-controls').hidden = true;
}
function avanzar(delta) {
  const destino = sectores[sectores.indexOf(seleccionado) + delta];
  if (destino) elegir(destino.n, true);
  else { detener(); pintarFicha(); }
}
function continuar() {
  pausar();
  intervalo = setInterval(() => avanzar(1), 15000);
  $('play-tour').textContent = 'Pausar';
  $('play-tour').title = 'Una ficha cada 15 segundos';
}
$('recorrido').onclick = () => {
  if (enRecorrido) { detener(); pintarFicha(); return; }
  resetFiltros();
  visibles = sectores;
  enRecorrido = true;
  $('tour-controls').hidden = false;
  $('recorrido').textContent = 'Salir del recorrido';
  $('recorrido').setAttribute('aria-pressed', 'true');
  elegir(sectores[0].n, true);
  continuar();
};
$('prev').onclick = () => { pausar(); avanzar(-1); };
$('next').onclick = () => { pausar(); avanzar(1); };
$('play-tour').onclick = () => intervalo ? pausar() : continuar();
// Video por sector: el visor salta al tramo marcado y, si se pide, sigue con el siguiente.
function verVideo(s, auto = enRecorrido) {
  if (enRecorrido) pausar();
  abrirVideo(s, {
    auto,
    siguiente: (n) => sectores.find(x => x.n > n && tieneVideo(x.n)) ?? null,
    sector: (n) => sectores.find(x => x.n === n) ?? null,
    alCambiar: (x) => {
      if (!visibles.includes(x)) { resetFiltros(); visibles = sectores; }
      elegir(x.n, enRecorrido);
    },
  });
}
$('video-open').onclick = () => seleccionado ? verVideo(seleccionado) : abrirVideo();
document.addEventListener('visibilitychange', () => { if (document.hidden && enRecorrido) pausar(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && enRecorrido && !$('cine').open) { detener(); pintarFicha(); }
});
pintar();
irA('mapa');
