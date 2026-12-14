// =============================================================================
// AcadVet USAM — Regla de asistencia del Grupo 3 de Bacteriología y Micología
// Solo aplica a esa materia (Ciclo II 2026). Un día cuenta como asistido si el
// alumno tiene AL MENOS UN registro presente/justificado ese día (inicio, fin
// o único), aunque el otro checkType no se haya registrado. El denominador son
// las clases fijas de cada área (una lista distinta por área: las fechas reales
// de clase de Área 1, Área 2 y Área 3 no coinciden entre sí).
// =============================================================================

export const MATERIA_GRUPO3_BACTERIO_ID = '-OvBIKpy9g6swRnwNm7g';

const FECHAS_CLASE_GRUPO3_AREA1 = [
  '2026-07-16', '2026-07-20', '2026-07-23', '2026-07-27', '2026-07-30',
  '2026-08-10', '2026-08-13', '2026-08-17', '2026-08-20', '2026-08-22',
];

const FECHAS_CLASE_GRUPO3_AREA2 = [
  '2026-08-31', '2026-09-03', '2026-09-07', '2026-09-10', '2026-09-14', '2026-09-17',
  '2026-09-21', '2026-09-24', '2026-09-28', '2026-10-01', '2026-10-05', '2026-10-08',
];

const FECHAS_CLASE_GRUPO3_AREA3 = [
  '2026-10-19', '2026-10-22', '2026-10-26', '2026-10-29', '2026-11-26',
];

const FECHAS_POR_AREA = {
  1: FECHAS_CLASE_GRUPO3_AREA1,
  2: FECHAS_CLASE_GRUPO3_AREA2,
  3: FECHAS_CLASE_GRUPO3_AREA3,
};

const esPresenteOJustificado = a => a.estado === 'presente' || a.estado === 'justificado';

// asists: registros de asistencia de un alumno (ya filtrados por área).
// areaNum: 1, 2 o 3 — selecciona el calendario de fechas de esa área.
// Retorna el porcentaje (0-100) o null si no hay registros.
export function calcAsistPctGrupo3(asists, areaNum) {
  if (!asists.length) return null;
  const fechasClase = FECHAS_POR_AREA[areaNum] ?? FECHAS_CLASE_GRUPO3_AREA2;
  const diasValidos = fechasClase.filter(fecha =>
    asists.some(a => a.fecha === fecha && esPresenteOJustificado(a))
  ).length;
  return Math.round((diasValidos / fechasClase.length) * 100);
}
