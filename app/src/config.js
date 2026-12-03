const clave = import.meta.env.VITE_ESRI_KEY?.trim();
export function mosaicosEsri(servicio) {
  const base = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
  const token = clave ? '?token=' + encodeURIComponent(clave) : '';
  return base + servicio + '/MapServer/tile/{z}/{y}/{x}' + token;
}
export const mosaicosOSM = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
