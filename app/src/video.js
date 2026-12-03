// Video 360° en YouTube. Sin GPS: cada sector se reproduce entre los tiempos
// marcados a mano (data/clips.json) y la progresiva se interpola por tiempo,
// por eso siempre se rotula como aproximada.
import clips from 'clips-fen';
import revision from './revision.json' with { type: 'json' };
import { km, metros, numero } from './inventario.js';

const VIDEO = 'vykWqsO-jpw';
const porSector = new Map(clips.map(c => [c.n, c]));
const $ = (id) => document.getElementById(id);
const dialog = $('cine');
const host = $('player-host');
const panel = $('video-state');
const texto = $('video-status');
const reintentar = $('retry-video');
const regla = $('regla-video');
let script, player, listo = false, intento = 0, timeout, reloj;
let actual = null;          // { s, clip }
let opciones = {};          // { siguiente(n) -> sector|null, alCambiar(sector) }

const hms = (t) => [Math.floor(t / 3600), Math.floor(t / 60) % 60, Math.floor(t % 60)]
  .map((v, i) => i ? String(v).padStart(2, '0') : String(v)).join(':');

function estado(mensaje, error = false) {
  panel.hidden = !mensaje;
  texto.textContent = mensaje;
  reintentar.hidden = !error;
}
function soltar() {
  intento++;
  listo = false;
  clearTimeout(timeout);
  clearInterval(reloj);
  window.onYouTubeIframeAPIReady = undefined;
  if (player) player.destroy();
  player = null;
  host.replaceChildren();
}

function rotular() {
  const fin = $('fin-sector');
  fin.hidden = true;
  if (!actual) {
    $('cine-kicker').textContent = 'RHINO AUDIOVISUALES';
    $('cine-title').textContent = 'Video 360° de la red';
    $('cine-pie').textContent = 'YouTube · Registro 360° · 08:28:30';
    regla.hidden = true;
    $('revision').textContent = revision.por_revisar
      ? 'Tiempos según capítulos · por revisar (' + revision.por_revisar + ' de ' + revision.total + ')'
      : 'Tiempos revisados · ' + revision.revisados + ' sectores';
    return;
  }
  const { s, clip } = actual;
  $('cine-kicker').textContent = 'SECTOR N.° ' + numero(s.n) + ' · VIDEO 360°';
  $('cine-title').textContent = s.sector;
  $('cine-pie').textContent = s.via + ' · ' + s.pi + ' – ' + s.pf + ' · ' + hms(clip.t_inicio) + ' – ' + hms(clip.t_fin);
  $('rv-pi').textContent = '○ ' + s.pi;
  $('rv-pf').textContent = s.pf + ' □';
  regla.hidden = false;
  regla.style.setProperty('--avance', '0');
  $('rv-pos').textContent = 'km ' + s.pi + ' aprox.';
  $('revision').textContent = clip.estado === 'revisado'
    ? 'Tiempos revisados'
    : 'Tiempos según capítulos del video · por revisar';
  $('sig-sector').hidden = !opciones.siguiente?.(s.n);
}

// Posición aproximada: interpolación lineal entre la progresiva de inicio y la de fin.
function progresiva(f) {
  const { s } = actual;
  const a = metros(s.pi), b = metros(s.pf);
  return km(Math.round(a + (b - a) * f));
}
// Sector cuyo tramo contiene el segundo t (los capítulos son contiguos).
const sectorEn = (t) => clips.find(c => t >= c.t_inicio && t < c.t_fin) ?? null;
let finAvisado = false;     // ya se pausó al final del sector actual
function pintarRegla(t) {
  const { clip } = actual;
  const dur = clip.t_fin - clip.t_inicio;
  const f = Math.min(1, Math.max(0, (t - clip.t_inicio) / dur));
  regla.style.setProperty('--avance', f.toFixed(4));
  $('rv-pos').textContent = 'km ' + progresiva(f) + ' aprox.';
  $('rv-reloj').textContent = hms(f * dur) + ' / ' + hms(dur);
}
function vigilar() {
  clearInterval(reloj);
  reloj = setInterval(() => {
    if (!listo || !player?.getCurrentTime) return;
    const t = player.getCurrentTime();
    const reproduciendo = player.getPlayerState() === 1;
    if (actual && t >= actual.clip.t_inicio - 1 && t < actual.clip.t_fin) {
      pintarRegla(t);
      if (t >= actual.clip.t_fin - 0.35 && reproduciendo && !finAvisado) terminar();
      return;
    }
    // Fuera del tramo: llegó al final, o se movió con la barra de YouTube.
    if (actual && reproduciendo && !finAvisado && t >= actual.clip.t_fin && t < actual.clip.t_fin + 1.5) return terminar();
    if (!reproduciendo && actual && finAvisado) return pintarRegla(t);
    const c = sectorEn(t);
    if (c && c.n !== actual?.s.n) {
      const s = opciones.sector?.(c.n);
      if (s) { actual = { s, clip: c }; finAvisado = false; rotular(); opciones.alCambiar?.(s); }
    } else if (!c && actual) {
      actual = null; rotular();
    }
  }, 250);
}
function terminar() {
  finAvisado = true;
  player.pauseVideo();
  player.seekTo(actual.clip.t_fin - 0.2, true);
  pintarRegla(actual.clip.t_fin);
  if ($('auto-sector').checked) {
    const sig = opciones.siguiente?.(actual.s.n);
    if (sig) return cargarSector(sig, true);
  }
  $('fin-sector').hidden = false;
}

function irA(t) {
  if (!listo) return;
  finAvisado = false;
  player.seekTo(t, true);
  player.playVideo();
}
function cargarSector(s, avisar = false) {
  const clip = porSector.get(s.n);
  actual = clip ? { s, clip } : null;
  finAvisado = false;
  rotular();
  if (!clip) estado('Este sector todavía no tiene tiempos marcados en el video.');
  else if (listo) { estado(''); irA(clip.t_inicio); }
  if (avisar) opciones.alCambiar?.(s);
}

function iniciar() {
  soltar();
  rotular();
  const id = intento;
  const fallar = () => {
    if (id !== intento) return;
    soltar();
    estado('YouTube no está disponible. Puedes cerrar el video y seguir consultando la carta.', true);
  };
  if (!navigator.onLine) return fallar();
  estado('Conectando con YouTube…');
  timeout = setTimeout(fallar, 15000);
  function montar() {
    if (id !== intento || !dialog.open) return;
    const nodo = document.createElement('div');
    host.replaceChildren(nodo);
    const inicio = actual ? Math.floor(actual.clip.t_inicio) : 0;
    player = new window.YT.Player(nodo, {
      videoId: VIDEO, width: '100%', height: '100%',
      playerVars: { playsinline: 1, hl: 'es', rel: 0, fs: 0, start: inicio, autoplay: actual ? 1 : 0, origin: location.origin },
      events: {
        onReady(e) {
          if (id !== intento) return;
          clearTimeout(timeout);
          listo = true;
          e.target.getIframe().title = 'Video 360° de la Red Vial N.° 4';
          estado('');
          if (actual) { e.target.seekTo(actual.clip.t_inicio, true); e.target.playVideo(); }
          vigilar();
        },
        onError: fallar,
      },
    });
  }
  if (window.YT?.Player) return montar();
  script?.remove();
  window.onYouTubeIframeAPIReady = montar;
  script = document.createElement('script');
  script.src = 'https://www.youtube.com/iframe_api';
  script.onerror = fallar;
  document.head.append(script);
}

/** Abre el video. Con un sector, reproduce solo su tramo; sin sector, el video completo. */
export function abrirVideo(sector = null, opts = {}) {
  opciones = opts;
  actual = sector && porSector.has(sector.n) ? { s: sector, clip: porSector.get(sector.n) } : null;
  finAvisado = false;
  $('auto-sector').checked = Boolean(opts.auto);
  if (dialog.open && listo && sector) return cargarSector(sector);
  if (!dialog.open) dialog.showModal();
  iniciar();
}
export const tieneVideo = (n) => porSector.has(n);

// Vista 360°: se arrastra con la «manito» sobre el video. YouTube no siempre
// deja arrastrar dentro de un reproductor embebido, así que se gira la cámara
// con setSphericalProperties (API oficial para videos 360). Un clic sin
// arrastre pausa o reanuda; la rueda acerca o aleja.
const mano = $('mano-360');
let vista = { yaw: 0, pitch: 0, fov: 100 };
let arrastre = null;
function aplicarVista() {
  if (!listo || !player?.setSphericalProperties) return;
  player.setSphericalProperties({ yaw: vista.yaw, pitch: vista.pitch, roll: 0, fov: vista.fov });
}
function leerVista() {
  const p = player?.getSphericalProperties?.();
  if (p && Number.isFinite(p.yaw)) vista = { yaw: p.yaw, pitch: p.pitch, fov: p.fov || vista.fov };
}
// El navegador puede iniciar su «arrastrar y soltar» nativo (texto
// seleccionado, elementos) y mostrar el cursor 🚫: eso corta el giro. Se
// bloquea por completo sobre la capa, como hace YouTube.
for (const ev of ['dragstart', 'selectstart', 'mousedown']) mano.addEventListener(ev, e => e.preventDefault());
mano.addEventListener('lostpointercapture', () => soltarMano());
mano.addEventListener('pointerdown', e => {
  if (!listo || e.button > 0) return;
  e.preventDefault();
  window.getSelection?.().removeAllRanges();
  pararInercia();
  leerVista();
  arrastre = { x: e.clientX, y: e.clientY, yaw: vista.yaw, pitch: vista.pitch, movio: false, muestras: [] };
  mano.setPointerCapture(e.pointerId);
  mano.classList.add('agarrando');
});
mano.addEventListener('pointermove', e => {
  if (!arrastre) return;
  const dx = e.clientX - arrastre.x, dy = e.clientY - arrastre.y;
  if (Math.abs(dx) + Math.abs(dy) > 4) arrastre.movio = true;
  const k = vista.fov / mano.clientWidth;          // grados por píxel
  const yaw = arrastre.yaw - dx * k;               // sin normalizar, para medir velocidad
  vista.yaw = (yaw % 360 + 360) % 360;
  vista.pitch = Math.max(-90, Math.min(90, arrastre.pitch + dy * k));
  arrastre.muestras.push({ t: performance.now(), yaw, pitch: vista.pitch });
  if (arrastre.muestras.length > 8) arrastre.muestras.shift();
  aplicarVista();
});
// Inercia al soltar (como YouTube): sigue con la velocidad del arrastre y se frena.
let inercia = 0;
function pararInercia() { cancelAnimationFrame(inercia); inercia = 0; }
function lanzarInercia(muestras) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ahora = performance.now();
  const recientes = muestras.filter(m => ahora - m.t < 100);
  if (recientes.length < 2) return;                 // se detuvo antes de soltar
  const a = recientes[0], b = recientes.at(-1);
  const dt = Math.max(16, b.t - a.t);
  let vy = (b.yaw - a.yaw) / dt, vp = (b.pitch - a.pitch) / dt;   // grados por ms
  const tope = 1.2;
  vy = Math.max(-tope, Math.min(tope, vy)); vp = Math.max(-tope, Math.min(tope, vp));
  let previo = ahora;
  const paso = (t) => {
    const d = Math.min(50, t - previo); previo = t;
    const roce = Math.pow(0.93, d / 16.7);
    vy *= roce; vp *= roce;
    if (Math.abs(vy) + Math.abs(vp) < 0.004 || !listo) { inercia = 0; return; }
    vista.yaw = ((vista.yaw + vy * d) % 360 + 360) % 360;
    vista.pitch = Math.max(-90, Math.min(90, vista.pitch + vp * d));
    aplicarVista();
    inercia = requestAnimationFrame(paso);
  };
  inercia = requestAnimationFrame(paso);
}
function soltarMano() {
  if (!arrastre) return;
  const clic = !arrastre.movio;
  if (!clic) lanzarInercia(arrastre.muestras);
  arrastre = null;
  mano.classList.remove('agarrando');
  if (!clic) mano.classList.add('usada');
  if (clic && listo) {
    if (player.getPlayerState() === 1) player.pauseVideo();
    else { $('fin-sector').hidden = true; player.playVideo(); }
  }
}
mano.addEventListener('pointerup', soltarMano);
mano.addEventListener('pointercancel', soltarMano);
mano.addEventListener('wheel', e => {
  if (!listo) return;
  e.preventDefault();
  leerVista();
  vista.fov = Math.max(30, Math.min(120, vista.fov + Math.sign(e.deltaY) * 6));
  aplicarVista();
}, { passive: false });
mano.addEventListener('keydown', e => {
  const giro = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[e.key];
  if (!giro || !listo) return;
  e.preventDefault();
  pararInercia();
  leerVista();
  vista.yaw = ((vista.yaw + giro[0]) % 360 + 360) % 360;
  vista.pitch = Math.max(-90, Math.min(90, vista.pitch + giro[1]));
  aplicarVista();
});

// Clic en la regla: salta a la progresiva aproximada correspondiente.
$('rv-eje').addEventListener('click', e => {
  if (!actual) return;
  const r = e.currentTarget.getBoundingClientRect();
  const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  const { clip } = actual;
  $('fin-sector').hidden = true;
  irA(clip.t_inicio + f * (clip.t_fin - clip.t_inicio));
});
$('rv-eje').addEventListener('keydown', e => {
  if (!actual || !listo || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  e.preventDefault();
  const { clip } = actual;
  const t = player.getCurrentTime() + (e.key === 'ArrowRight' ? 10 : -10);
  irA(Math.min(clip.t_fin - 1, Math.max(clip.t_inicio, t)));
});
// Pantalla completa del contenedor (no del iframe), para conservar la manito 360°.
$('completa-360').onclick = () => {
  const caja = document.querySelector('.pantalla');
  if (document.fullscreenElement) document.exitFullscreen();
  else caja.requestFullscreen?.();
};
// Cruceta 360° como la de YouTube: clic = un paso; mantener = giro continuo.
function girar(dyaw, dpitch) {
  if (!listo) return;
  pararInercia();
  leerVista();
  vista.yaw = ((vista.yaw + dyaw) % 360 + 360) % 360;
  vista.pitch = Math.max(-90, Math.min(90, vista.pitch + dpitch));
  aplicarVista();
}
let girando;
for (const b of document.querySelectorAll('#pad-360 button')) {
  const [dy, dp] = b.dataset.giro.split(',').map(Number);
  b.addEventListener('pointerdown', e => {
    e.preventDefault();
    girar(dy, dp);
    clearInterval(girando);
    girando = setInterval(() => girar(dy / 4, dp / 4), 60);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => clearInterval(girando));
  b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); girar(dy, dp); } });
}
// Teclas W A S D, como en YouTube.
document.addEventListener('keydown', e => {
  if (!dialog.open || e.target.closest?.('input,select,textarea')) return;
  const giro = { w: [0, 8], s: [0, -8], a: [-12, 0], d: [12, 0] }[e.key.toLowerCase()];
  if (giro) { e.preventDefault(); girar(...giro); }
});
// Doble clic sobre el video: pantalla completa (como en YouTube).
mano.addEventListener('dblclick', () => $('completa-360').click());
$('salir-completa').onclick = () => document.exitFullscreen?.();
// Botón ⤢ con el aspecto del de YouTube: agranda el contenedor (video + manito + cruceta).
$('agrandar-360').onclick = () => $('completa-360').click();
document.addEventListener('fullscreenchange', () => {
  const dentro = document.fullscreenElement === document.querySelector('.pantalla');
  $('agrandar-360').classList.toggle('dentro', dentro);
  $('agrandar-360').setAttribute('aria-label', dentro ? 'Salir de pantalla completa' : 'Pantalla completa');
});
$('repetir-sector').onclick = () => { $('fin-sector').hidden = true; if (actual) irA(actual.clip.t_inicio); };
$('sig-sector').onclick = () => {
  const sig = actual && opciones.siguiente?.(actual.s.n);
  if (sig) cargarSector(sig, true);
};
$('cerrar-cine').onclick = () => dialog.close();
dialog.addEventListener('close', () => { pararInercia(); soltar(); opciones.alCerrar?.(); });
window.addEventListener('offline', () => { if (dialog.open) iniciar(); });
reintentar.onclick = iniciar;
