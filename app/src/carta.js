import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { eventos, numero } from './inventario.js';
import { mosaicosEsri, mosaicosOSM } from './config.js';

export function crearCarta(sectores, geojson, elegir) {
  const mapa = L.map('leaf', {
    attributionControl: false, zoomControl: false, minZoom: 3, maxZoom: 21,
    zoomSnap: 0.25, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false,
  });
  L.control.zoom({ position: 'bottomleft', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(mapa);
  L.control.scale({ imperial: false, position: 'bottomright' }).addTo(mapa);
  const fichas = new Map(sectores.map(s => [s.n, s]));
  const trazos = new Map();
  const limites = L.latLngBounds([]);
  const capaTrazos = L.layerGroup().addTo(mapa);
  const extremos = L.layerGroup().addTo(mapa);
  const pines = L.layerGroup().addTo(mapa);
  let visibles = sectores, activo = null;
  for (const feature of geojson.features) {
    const s = fichas.get(feature.properties.n);
    const trazo = L.geoJSON(feature, { style: { color: eventos.get(s.tipo), weight: 5, lineCap: 'round' } })
      .on('click', () => elegir(s.n));
    const bounds = trazo.getBounds().extend([s.la1, s.lo1]).extend([s.la2, s.lo2]);
    limites.extend(bounds);
    trazos.set(s.n, { trazo, bounds });
  }
  function encuadrar(bounds) {
    mapa.fitBounds(bounds, { padding: [30, 34], maxZoom: 19, animate: false });
  }
  encuadrar(limites);
  const selector = document.querySelector('#base');
  const estado = document.querySelector('#base-status');
  let fondo, version = 0;
  function mostrarFondo(nombre, aviso = '') {
    const id = ++version;
    if (fondo) fondo.remove();
    selector.value = nombre;
    mapa.getContainer().dataset.base = nombre;
    estado.textContent = aviso;
    document.querySelector('.credit').textContent = {
      Carta: 'Powered by Esri · Esri y proveedores', 'Satélite': 'Powered by Esri · Esri, Maxar, Earthstar Geographics y proveedores',
      'Plano OSM': '© OpenStreetMap', 'Sin fondo': 'Trazos: KML del proyecto',
    }[nombre];
    estado.hidden = !aviso;
    const esri = (servicio, maxNativeZoom, opacity = 1) =>
      L.tileLayer(mosaicosEsri(servicio), { maxZoom: 21, maxNativeZoom, opacity });
    const fondos = {
      Carta: () => [esri('Canvas/World_Light_Gray_Base', 16), esri('Elevation/World_Hillshade', 16, 0.28), esri('Canvas/World_Light_Gray_Reference', 16)],
      'Satélite': () => [esri('World_Imagery', 19), esri('Reference/World_Boundaries_and_Places', 19)],
      'Plano OSM': () => [L.tileLayer(mosaicosOSM, { maxZoom: 21, maxNativeZoom: 19 })],
      'Sin fondo': () => [],
    };
    const layers = fondos[nombre]();
    for (const layer of layers) {
      let fallos = 0;
      layer.on('tileload', () => { fallos = 0; });
      layer.on('tileerror', () => {
        // Se esperan varios fallos para tolerar un mosaico aislado.
        if (++fallos < 2 || id !== version) return;
        const alterno = nombre === 'Plano OSM' || !navigator.onLine ? 'Sin fondo' : 'Plano OSM';
        queueMicrotask(() => {
          if (id === version) mostrarFondo(alterno, 'Falló la carga de ' + nombre + '. Fondo actual: ' + alterno + '.');
        });
      });
    }
    fondo = L.layerGroup(layers).addTo(mapa);
  }
  selector.onchange = () => mostrarFondo(selector.value);
  function desconectado() {
    mostrarFondo('Sin fondo', 'Sin conexión. Los sectores y sus trazos siguen disponibles.');
  }
  window.addEventListener('offline', desconectado);
  if (navigator.onLine) mostrarFondo('Carta');
  else desconectado();

  function dibujarPines() {
    pines.clearLayers();
    const grupos = [];
    for (const s of visibles) {
      const ll = trazos.get(s.n).bounds.getCenter();
      const xy = mapa.project(ll);
      const vecino = s.n !== activo && grupos.find(g => g.filas[0].n !== activo && g.xy.distanceTo(xy) < 32);
      if (vecino) vecino.filas.push(s);
      else grupos.push({ filas: [s], xy, ll });
    }
    for (const { filas, ll } of grupos) {
      const s = filas[0], grupo = filas.length > 1;
      const etiqueta = grupo ? 'Acercar grupo de ' + filas.length + ' sectores' : 'N.° ' + s.n + ' · ' + s.sector;
      const icon = L.divIcon({
        className: 'pin-wrap', iconSize: [30, 28], iconAnchor: [15, 28],
        html: grupo ? '<span class="pin grupo">' + filas.length + '</span>' :
          '<span class="pin' + (s.n === activo ? ' activo' : '') + '" style="--evento:' + eventos.get(s.tipo) + '">' + numero(s.n) + '</span>',
      });
      const marker = L.marker(ll, { icon, title: etiqueta, alt: etiqueta, zIndexOffset: s.n === activo ? 500 : 0 }).addTo(pines);
      marker.getElement().setAttribute('aria-label', etiqueta);
      marker.on('click', () => {
        if (!grupo) return elegir(s.n);
        const centers = L.latLngBounds(filas.map(f => trazos.get(f.n).bounds.getCenter()));
        encuadrar(centers);
      });
    }
  }
  mapa.on('zoomend', dibujarPines);
  function dibujar(filas, n) {
    visibles = filas;
    activo = n;
    capaTrazos.clearLayers();
    extremos.clearLayers();
    for (const s of filas) {
      const trazo = trazos.get(s.n).trazo;
      trazo.setStyle({ weight: s.n === n ? 8 : 5, opacity: n == null || s.n === n ? 1 : 0.65 });
      trazo.addTo(capaTrazos);
      const color = eventos.get(s.tipo);
      L.circleMarker([s.la1, s.lo1], { radius: s.n === n ? 6 : 3, color, fillColor: '#f7f6ee',
        fillOpacity: 1, weight: 2 }).on('click', () => elegir(s.n)).addTo(extremos);
      L.marker([s.la2, s.lo2], { keyboard: false, title: 'Fin · ' + s.pf, icon: L.divIcon({
        className: 'fin', html: '', iconSize: [8, 8], iconAnchor: [4, 4],
      }), zIndexOffset: -50 }).on('click', () => elegir(s.n)).addTo(extremos);
    }
    dibujarPines();
  }
  function abrirSector(s) {
    encuadrar(trazos.get(s.n).bounds);
    const pliegue = document.querySelector('#map-fold');
    const p = mapa.latLngToContainerPoint([s.la1, s.lo1]);
    pliegue.hidden = false;
    pliegue.style.left = p.x + 'px';
    pliegue.style.top = p.y + 'px';
    pliegue.getAnimations().forEach(a => a.cancel());
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      pliegue.animate([
        { transform: 'perspective(420px) rotateY(0deg)', opacity: 0 },
        { transform: 'perspective(420px) rotateY(-42deg)', opacity: 0.95, offset: 0.35 },
        { transform: 'perspective(420px) rotateY(-105deg)', opacity: 0 },
      ], { duration: 480 });
    }
  }
  let ultimoTamano = '';
  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = mapa.getContainer();
    if (!w || !h) { ultimoTamano = ''; return; }
    if (ultimoTamano === w + '/' + h) return;
    ultimoTamano = w + '/' + h;
    mapa.invalidateSize({ pan: false });
    encuadrar(activo == null ? limites : trazos.get(activo).bounds);
  }).observe(mapa.getContainer());
  return { dibujar, abrirSector, toda: () => encuadrar(limites) };
}
