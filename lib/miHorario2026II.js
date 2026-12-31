// lib/miHorario2026II.js
// Horario de EJEMPLO (ficticio) para probar la app: VIII ciclo de Ingeniería de Sistemas UNU con los
// cursos y créditos del Plan 2024-I. Docentes, aulas y horas son inventados. El horario real de cada
// quien se importa desde un .json o se trae de la nube desde Ajustes.

(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = factory();
  } else {
    const mod = factory();
    root.UNUMiHorario2026II = mod;
    Object.assign(root, mod);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const CICLO_PRESET_2026_II = Object.freeze({
    id: "ciclo_unu_2026_2_viii",
    nombre: "Ciclo 2026-II (ejemplo)",
    fecha_inicio: "2026-08-31",
    fecha_fin: "2026-12-27"
  });

  const AVISO = "Curso de ejemplo. Importa tu horario real desde un .json o tráelo de la nube en Ajustes.";

  // [clave, nombre, créditos, color, aula]
  const CURSOS_2026_II = Object.freeze([
    ["taller_desarrollo", "Taller de Desarrollo", 2, "#BAE6FD", "Lab de ejemplo 1"],
    ["modelos_simulacion", "Modelos y Simulación de Sistemas", 3, "#C7D2FE", "Aula de ejemplo 2"],
    ["software_libre", "Desarrollo de Soluciones en Software Libre", 3, "#BBF7D0", "Lab de ejemplo 1"],
    ["sistemas_distribuidos", "Sistemas Distribuidos", 3, "#FED7AA", "Lab de ejemplo 2"],
    ["derecho_informatico", "Derecho Informático", 2, "#F5D0FE", "Aula de ejemplo 1"],
    ["practicas_pre_ii", "Práctica Pre Profesional II", 2, "#99F6E4", ""]
  ].map(([key, nombre, creditos, color, aula]) => Object.freeze({
    key,
    nombre,
    ciclo_curso: "VIII",
    tipo_condicion: "obligatorio",
    grupo_seccion: "A",
    profesor: "Docente de ejemplo",
    aula,
    color,
    creditos,
    notas: AVISO
  })));

  const SESIONES_2026_II = Object.freeze([
    ["taller_desarrollo", "LUNES", "08:00", "09:40"],
    ["modelos_simulacion", "MARTES", "08:00", "09:40"],
    ["software_libre", "MARTES", "10:00", "11:40"],
    ["sistemas_distribuidos", "MIERCOLES", "08:00", "10:30"],
    ["modelos_simulacion", "JUEVES", "08:00", "09:40"],
    ["derecho_informatico", "JUEVES", "10:00", "11:40"],
    ["software_libre", "VIERNES", "10:00", "11:40"],
    ["practicas_pre_ii", "SABADO", "09:00", "12:00"]
  ].map(([cursoKey, dia_semana, hora_inicio, hora_fin]) => Object.freeze({
    cursoKey,
    dia_semana,
    hora_inicio,
    hora_fin,
    aula: CURSOS_2026_II.find((c) => c.key === cursoKey).aula
  })));

  function construirHorario2026II(opts = {}) {
    const genId = typeof opts.generarId === "function"
      ? opts.generarId
      : (prefix) => `${prefix}_${Math.random().toString(36).slice(2, 10)}`;

    const cicloId = opts.cicloId || CICLO_PRESET_2026_II.id;
    const fechaInicio = opts.fechaInicio || CICLO_PRESET_2026_II.fecha_inicio;
    const fechaFin = opts.fechaFin || CICLO_PRESET_2026_II.fecha_fin;

    const ciclo = {
      id: cicloId,
      nombre: CICLO_PRESET_2026_II.nombre,
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      estado: "activo",
      creado_por_usuario: true,
      fecha_creacion: new Date().toISOString()
    };

    const keyToCursoId = new Map();
    const cursos = CURSOS_2026_II.map((c) => {
      const id = genId(`cur_${c.key}`);
      keyToCursoId.set(c.key, id);
      return {
        id,
        ciclo_id: cicloId,
        ciclo_curso: c.ciclo_curso,
        tipo_condicion: c.tipo_condicion,
        codigo_asignatura: "",
        grupo_seccion: c.grupo_seccion,
        nombre: c.nombre,
        profesor: c.profesor,
        aula: c.aula,
        color: c.color,
        creditos: c.creditos,
        notas: c.notas,
        evaluacion: { parcial: null, final: null, practicas: [] }
      };
    });

    const clases = SESIONES_2026_II.map((s, idx) => ({
      id: genId(`cls_${idx}`),
      curso_id: keyToCursoId.get(s.cursoKey),
      ciclo_id: cicloId,
      tipo: "curso",
      dia_semana: s.dia_semana,
      hora_inicio: s.hora_inicio,
      hora_fin: s.hora_fin,
      aula: s.aula
    }));

    return { ciclo, cursos, clases };
  }

  return {
    CICLO_PRESET_2026_II,
    CURSOS_2026_II,
    SESIONES_2026_II,
    construirHorario2026II
  };
});
