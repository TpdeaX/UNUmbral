/**
 * UNUmbral — lib/asistencia.js
 * Lógica pura de cálculo de ciclo académico, excepciones de clase y asistencia.
 * 100% offline, sin dependencias de DOM, Dexie ni Capacitor para pruebas con node --test.
 */

/**
 * Convierte una fecha a string YYYY-MM-DD en zona horaria local.
 * @param {Date} d
 * @returns {string}
 */
function fechaAString(d) {
  const anio = d.getFullYear();
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

/**
 * Parsea YYYY-MM-DD a objeto Date a las 00:00:00 locales.
 * @param {string} str
 * @returns {Date|null}
 */
function parsearFechaLocal(str) {
  if (!str || typeof str !== 'string') return null;
  const partes = str.split('-').map(Number);
  if (partes.length !== 3 || partes.some(isNaN)) return null;
  return new Date(partes[0], partes[1] - 1, partes[2], 0, 0, 0, 0);
}

/**
 * Feriado nacional oficial de Perú para una fecha (null si no es feriado).
 * Usa lib/feriadosPeru.js (require en Node, UNUFeriadosPeru en el navegador).
 * @param {string} fechaStr YYYY-MM-DD
 * @returns {{ fecha: string, nombre: string, tipo: string } | null}
 */
function obtenerFeriadoOficial(fechaStr) {
  let mod = null;
  if (typeof module !== 'undefined' && module.exports) {
    try { mod = require('./feriadosPeru.js'); } catch (_) { mod = null; }
  } else if (typeof UNUFeriadosPeru !== 'undefined') {
    mod = UNUFeriadosPeru;
  }
  return mod ? mod.obtenerFeriadoPeruFecha(fechaStr) : null;
}

/**
 * Detalle del feriado de una fecha: manual (excepción 'feriado') u oficial de Perú.
 * Una excepción 'clase_excepcional' (recuperación) anula cualquier feriado de esa fecha.
 * @param {string} fechaStr YYYY-MM-DD
 * @param {Array} excepciones
 * @param {{ oficiales?: boolean }} [opts] oficiales:false ignora el calendario nacional
 * @returns {{ esFeriado: boolean, motivo: string|null, oficial: boolean, claseExcepcional: boolean }}
 */
function obtenerInfoFeriado(fechaStr, excepciones = [], opts = {}) {
  const vacio = { esFeriado: false, motivo: null, oficial: false, claseExcepcional: false };
  if (!fechaStr || !Array.isArray(excepciones)) return vacio;
  const delDia = excepciones.filter(ex => ex && ex.fecha === fechaStr);
  if (delDia.some(ex => ex.tipo === 'clase_excepcional')) {
    return { ...vacio, claseExcepcional: true };
  }
  const manual = delDia.find(ex => ex.tipo === 'feriado');
  if (manual) {
    return { esFeriado: true, motivo: manual.motivo || 'Feriado', oficial: false, claseExcepcional: false };
  }
  if (opts && opts.oficiales === false) return vacio;
  const oficial = obtenerFeriadoOficial(fechaStr);
  if (oficial) {
    return { esFeriado: true, motivo: oficial.nombre, oficial: true, claseExcepcional: false };
  }
  return vacio;
}

/**
 * Verifica si una fecha es feriado: nacional oficial de Perú o marcado a mano,
 * salvo que exista una excepción 'clase_excepcional' para esa fecha.
 * @param {string} fechaStr YYYY-MM-DD
 * @param {Array} excepciones
 * @param {{ oficiales?: boolean }} [opts]
 * @returns {boolean}
 */
function esDiaFeriado(fechaStr, excepciones = [], opts = {}) {
  return obtenerInfoFeriado(fechaStr, excepciones, opts).esFeriado;
}

/**
 * Verifica si una clase o curso específico está cancelado en una fecha dada.
 * @param {string} claseId
 * @param {string} cursoId
 * @param {string} fechaStr YYYY-MM-DD
 * @param {Array} excepciones
 * @param {{ oficiales?: boolean }} [opts]
 * @returns {boolean}
 */
function esClaseCancelada(claseId, cursoId, fechaStr, excepciones = [], opts = {}) {
  if (!fechaStr || !Array.isArray(excepciones)) return false;
  if (esDiaFeriado(fechaStr, excepciones, opts)) return true;
  return excepciones.some(ex => {
    if (!ex || ex.fecha !== fechaStr) return false;
    if (ex.tipo === 'cancelada') {
      if (claseId && ex.clase_id === claseId) return true;
      if (cursoId && ex.curso_id === cursoId && !ex.clase_id) return true;
    }
    return false;
  });
}

/**
 * Obtiene todas las fechas de sesión proyectadas para las clases de un curso
 * en el rango del ciclo académico [cicloInicio, cicloFin], anotando excepciones.
 * 
 * @param {Array} clasesDelCurso Clases del curso con { id, dia_semana, hora_inicio, hora_fin }
 * @param {string} cicloInicio YYYY-MM-DD
 * @param {string} cicloFin YYYY-MM-DD
 * @param {Array} excepciones Array de excepciones
 * @param {{ oficiales?: boolean }} [opts] oficiales:true descuenta además los feriados nacionales de Perú (por defecto solo las excepciones registradas)
 * @returns {Array<{ fecha: string, diaSemana: number, claseId: string, cancelada: boolean, feriado: boolean, motivo?: string }>}
 */

const DIAS_A_NUMERO = {
  LUNES: 1, MARTES: 2, MIERCOLES: 3, JUEVES: 4, VIERNES: 5, SABADO: 6, DOMINGO: 7,
  LUN: 1, MAR: 2, MIE: 3, JUE: 4, VIE: 5, SAB: 6, DOM: 7
};

/**
 * Normaliza cualquier formato de día de semana ("LUNES", "lun", 1..7) al entero 1..7 (1=Lunes, 7=Domingo).
 * @param {string|number} val
 * @returns {number|null}
 */
function parsearDiaSemana(val) {
  if (typeof val === 'number' && Number.isInteger(val) && val >= 1 && val <= 7) return val;
  const s = String(val || '').trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (DIAS_A_NUMERO[s]) return DIAS_A_NUMERO[s];
  const num = parseInt(s, 10);
  return (num >= 1 && num <= 7) ? num : null;
}

/**
 * Calcula la fecha de fin de un ciclo académico de 17 semanas a partir del lunes de inicio.
 * 17 semanas = 118 días de diferencia (inicia lunes S1, finaliza domingo S17).
 * @param {string} inicioLunesStr YYYY-MM-DD
 * @returns {string|null} YYYY-MM-DD
 */
function calcularFinCiclo17Semanas(inicioLunesStr) {
  const d = parsearFechaLocal(inicioLunesStr);
  if (!d) return null;
  const dFin = new Date(d.getTime());
  dFin.setDate(dFin.getDate() + (17 * 7 - 1));
  return fechaAString(dFin);
}

/**
 * Proyecta las 17 semanas completas de un ciclo académico estructurado,
 * identificando semana actual, fechas límites y destacando la Semana 8 de Exámenes Parciales.
 * @param {string} inicioLunesStr YYYY-MM-DD
 * @param {string} [fechaHoyStr] YYYY-MM-DD
 * @returns {Array<{ numero: number, fechaInicio: string, fechaFin: string, esSemanaActual: boolean, esSemanaExamenes: boolean, esSemanaFinal: boolean, titulo: string }>}
 */
function proyectarSemanasCiclo(inicioLunesStr, fechaHoyStr = null) {
  const dInicio = parsearFechaLocal(inicioLunesStr);
  if (!dInicio) return [];
  const hoyStr = fechaHoyStr || fechaAString(new Date());

  const semanas = [];
  for (let s = 1; s <= 17; s++) {
    const dIniSem = new Date(dInicio.getTime());
    dIniSem.setDate(dIniSem.getDate() + (s - 1) * 7);
    const dFinSem = new Date(dIniSem.getTime());
    dFinSem.setDate(dFinSem.getDate() + 6);

    const fIniStr = fechaAString(dIniSem);
    const fFinStr = fechaAString(dFinSem);
    const esSemanaActual = hoyStr >= fIniStr && hoyStr <= fFinStr;
    const esSemanaExamenes = s === 8; // Semana 8: Exámenes Parciales
    const esSemanaFinal = s === 17; // Semana 17: Evaluaciones Finales y Cierre

    semanas.push({
      numero: s,
      fechaInicio: fIniStr,
      fechaFin: fFinStr,
      inicio: fIniStr,
      fin: fFinStr,
      esSemanaActual,
      esActual: esSemanaActual,
      esSemanaExamenes,
      esExamenParcial: esSemanaExamenes,
      esSemanaFinal,
      esExamenFinal: esSemanaFinal,
      titulo: esSemanaExamenes ? 'Semana 8 (Exámenes Parciales)' : (esSemanaFinal ? 'Semana 17 (Exámenes Finales)' : `Semana ${s}`)
    });
  }
  return semanas;
}

function fechasDeSesion(clasesDelCurso = [], cicloInicio, cicloFin, excepciones = [], opts = {}) {
  if (!cicloInicio || !cicloFin || !Array.isArray(clasesDelCurso) || clasesDelCurso.length === 0) {
    return [];
  }

  const dInicio = parsearFechaLocal(cicloInicio);
  const dFin = parsearFechaLocal(cicloFin);

  if (!dInicio || !dFin || dInicio > dFin) {
    return [];
  }

  // Agrupar clases por dia_semana (acepta 1..7 o "LUNES", "MARTES", etc.)
  const clasesPorDia = new Map();
  for (const c of clasesDelCurso) {
    const dia = parsearDiaSemana(c.dia_semana);
    if (dia) {
      if (!clasesPorDia.has(dia)) {
        clasesPorDia.set(dia, []);
      }
      clasesPorDia.get(dia).push(c);
    }
  }

  const resultado = [];
  const actual = new Date(dInicio.getTime());

  while (actual <= dFin) {
    const fechaStr = fechaAString(actual);
    const jsDay = actual.getDay();
    const diaSemana = jsDay === 0 ? 7 : jsDay;

    const clasesHoy = clasesPorDia.get(diaSemana) || [];

    for (const c of clasesHoy) {
      const infoFeriado = obtenerInfoFeriado(fechaStr, excepciones, { oficiales: Boolean(opts && opts.oficiales) });
      const feriado = infoFeriado.esFeriado;
      const exCancelada = excepciones.find(ex =>
        ex && ex.fecha === fechaStr && ex.tipo === 'cancelada' &&
        (ex.clase_id === c.id || (ex.curso_id === c.curso_id && !ex.clase_id))
      );
      const cancelada = feriado || Boolean(exCancelada);
      const motivo = feriado
        ? (infoFeriado.motivo || 'Feriado')
        : (exCancelada?.motivo || (cancelada ? 'Clase cancelada' : undefined));

      resultado.push({
        fecha: fechaStr,
        diaSemana,
        claseId: c.id,
        horaInicio: c.hora_inicio,
        horaFin: c.hora_fin,
        cancelada,
        feriado,
        motivo
      });
    }

    actual.setDate(actual.getDate() + 1);
  }

  return resultado;
}

/**
 * Calcula el número total de sesiones reales de un curso en el ciclo,
 * deduciendo feriados y clases canceladas.
 * 
 * @param {Array} clasesDelCurso
 * @param {string} cicloInicio
 * @param {string} cicloFin
 * @param {Array} excepciones
 * @returns {number}
 */
function totalSesiones(clasesDelCurso = [], cicloInicio, cicloFin, excepciones = [], opts = {}) {
  const sesiones = fechasDeSesion(clasesDelCurso, cicloInicio, cicloFin, excepciones, opts);
  return sesiones.filter(s => !s.cancelada && !s.feriado).length;
}

/**
 * Calcula el resumen completo de asistencia para un curso.
 * 
 * @param {Object} params
 * @param {string} params.cursoId
 * @param {Array} params.clasesDelCurso
 * @param {Array} params.asistencias Array de registros { curso_id, fecha, estado: 'presente'|'falta'|'justificada' }
 * @param {string} params.cicloInicio
 * @param {string} params.cicloFin
 * @param {Array} params.excepciones
 * @param {number} [params.limiteFaltasPct=30]
 * @param {string} [params.fechaHoy] YYYY-MM-DD de referencia (opcional, default hoy local)
 * @param {boolean} [params.oficiales=false] true descuenta también los feriados nacionales de Perú
 * @returns {Object}
 */
function resumenAsistencia({
  cursoId,
  clasesDelCurso = [],
  asistencias = [],
  cicloInicio,
  cicloFin,
  excepciones = [],
  limiteFaltasPct = 30,
  fechaHoy = null,
  oficiales = false
}) {
  const hoyStr = fechaHoy || fechaAString(new Date());
  const todasLasSesiones = fechasDeSesion(clasesDelCurso, cicloInicio, cicloFin, excepciones, { oficiales });
  const sesionesValidas = todasLasSesiones.filter(s => !s.cancelada && !s.feriado);
  const totalSes = sesionesValidas.length;

  const sesionesHastaHoy = sesionesValidas.filter(s => s.fecha <= hoyStr);
  const sesionesTranscurridas = sesionesHastaHoy.length;

  // Filtrar asistencias registradas para este curso
  const asistenciasCurso = (asistencias || []).filter(a => a && a.curso_id === cursoId);

  const asistenciasMap = new Map();
  for (const a of asistenciasCurso) {
    if (a && a.fecha) {
      // Solo los registros antiguos sin clase_id valen para cualquier sesión del día
      if (a.clase_id) asistenciasMap.set(a.clase_id + '_' + a.fecha, a.estado);
      else asistenciasMap.set(a.fecha, a.estado);
    }
  }

  let presentes = 0;
  let faltas = 0;
  let justificadas = 0;

  if (todasLasSesiones.length === 0) {
    for (const a of asistenciasCurso) {
      if (a.estado === 'presente') presentes++;
      else if (a.estado === 'falta') faltas++;
      else if (a.estado === 'justificada') justificadas++;
    }
  } else {
    for (const s of todasLasSesiones) {
      if (s.cancelada || s.feriado) continue;
      const estado = (s.claseId && asistenciasMap.get(s.claseId + '_' + s.fecha)) || asistenciasMap.get(s.fecha);
      if (estado === 'falta') {
        faltas++;
      } else if (estado === 'justificada') {
        justificadas++;
      } else if (estado === 'presente') {
        presentes++;
      } else if (s.fecha < hoyStr) {
        // Sesión que ya pasó sin registro explícito: asistido por defecto
        presentes++;
      }
    }
  }

  // Porcentaje de faltas respecto al total del ciclo (sin ciclo definido: sobre los registros)
  const base = totalSes || (todasLasSesiones.length === 0 ? asistenciasCurso.length : 0);
  const pctCiclo = base > 0 ? (faltas / base) * 100 : 0;
  // Porcentaje de faltas respecto a las transcurridas
  const pctTranscurrido = sesionesTranscurridas > 0 ? (faltas / sesionesTranscurridas) * 100 : 0;

  const limitePct = Number(limiteFaltasPct) || 30;
  const maxFaltasPermitidas = totalSes > 0 ? Math.floor(totalSes * (limitePct / 100)) : 0;
  const faltasRestantes = Math.max(0, maxFaltasPermitidas - faltas);
  const enRiesgo = totalSes > 0 && faltas > 0 && faltas >= maxFaltasPermitidas;

  // Tres avisos escalonados: un tercio, dos tercios y el límite completo
  const umbralActual = [limitePct, limitePct * 2 / 3, limitePct / 3].find(u => pctCiclo >= u - 1e-9) || 0;

  return {
    cursoId,
    totalSesiones: totalSes,
    sesionesTranscurridas,
    presentes,
    faltas,
    justificadas,
    porcentajeFaltasCiclo: Math.round(pctCiclo * 10) / 10,
    porcentajeFaltasTranscurrido: Math.round(pctTranscurrido * 10) / 10,
    limiteFaltasPct: limitePct,
    maxFaltasPermitidas,
    faltasRestantes,
    enRiesgo,
    umbralActual,
    todasLasSesiones
  };
}

/**
 * Detecta si al sumar una falta se cruza un nuevo umbral (ej. 10%, 20%, 30%).
 * 
 * @param {number} faltasAntes
 * @param {number} faltasDespues
 * @param {number} totalSesiones
 * @param {number[]} [umbrales=[10, 20, 30]]
 * @returns {number|null} El umbral más alto cruzado o null si ninguno
 */
function detectarUmbralCruzado(faltasAntes, faltasDespues, totalSesiones, umbrales = [10, 20, 30]) {
  if (totalSesiones <= 0 || faltasDespues <= faltasAntes) return null;

  const pctAntes = (faltasAntes / totalSesiones) * 100;
  const pctDespues = (faltasDespues / totalSesiones) * 100;

  const umbralesOrdenados = [...umbrales].sort((a, b) => b - a);
  for (const u of umbralesOrdenados) {
    if (pctAntes < u && pctDespues >= u) {
      return u;
    }
  }

  return null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    fechaAString,
    parsearFechaLocal,
    parsearDiaSemana,
    calcularFinCiclo17Semanas,
    proyectarSemanasCiclo,
    obtenerFeriadoOficial,
    obtenerInfoFeriado,
    esDiaFeriado,
    esClaseCancelada,
    fechasDeSesion,
    totalSesiones,
    resumenAsistencia,
    detectarUmbralCruzado
  };
} else if (typeof window !== 'undefined') {
  window.fechaAString = fechaAString;
  window.parsearFechaLocal = parsearFechaLocal;
  window.parsearDiaSemana = parsearDiaSemana;
  window.calcularFinCiclo17Semanas = calcularFinCiclo17Semanas;
  window.proyectarSemanasCiclo = proyectarSemanasCiclo;
  window.obtenerFeriadoOficial = obtenerFeriadoOficial;
  window.obtenerInfoFeriado = obtenerInfoFeriado;
  window.esDiaFeriado = esDiaFeriado;
  window.esClaseCancelada = esClaseCancelada;
  window.fechasDeSesion = fechasDeSesion;
  window.totalSesiones = totalSesiones;
  window.resumenAsistencia = resumenAsistencia;
  window.detectarUmbralCruzado = detectarUmbralCruzado;
}
