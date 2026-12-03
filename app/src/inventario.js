export const eventos = new Map([
  ['Socavación o colapso de la obra', '#E2394C'],
  ['Huaico o lodo sobre la plataforma', '#B98250'],
  ['Desborde de río, canal o acequia', '#3D8FE4'],
  ['Erosión del terraplén o pérdida de carril', '#E7801F'],
  ['Colmatación de la obra de drenaje', '#1FAE9D'],
  ['Deslizamiento de talud', '#9D78F0'],
]);

export const km = (m) => Math.floor(m / 1000) + '+' + String(m % 1000).padStart(3, '0');
export const metros = (p) => {
  const m = /^(\d+)\s*\+\s*(\d{3})$/.exec(p);
  return m ? Number(m[1]) * 1000 + Number(m[2]) : NaN;
};
export const numero = (n) => String(n).padStart(2, '0');
export const cantidad = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
export function viaCorta(via) {
  if (via.includes('PE-1N')) return 'PE-1N';
  if (via.includes('Chimbote')) return 'Evitamiento de Chimbote';
  if (via.includes('Salaverry')) return 'Ramal a Salaverry';
  return via;
}
const normalizar = (s) => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function filtrar(sectores, consulta, tipos) {
  const q = normalizar(consulta);
  const m = metros(q.replace(/^km\s*/, ''));
  return sectores.filter(s => {
    if (tipos.size && !tipos.has(s.tipo)) return false;
    if (Number.isFinite(m)) {
      const a = metros(s.pi), b = metros(s.pf);
      return m >= Math.min(a, b) && m <= Math.max(a, b);
    }
    if (/^\d+$/.test(q)) return s.n === Number(q);
    return normalizar(s.sector).includes(q);
  });
}
