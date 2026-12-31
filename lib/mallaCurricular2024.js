/**
 * UNUmbral — lib/mallaCurricular2024.js
 * Plan de estudios 2024-I de Ingeniería de Sistemas (UNU): solo la estructura curricular pública
 * (códigos, créditos, ciclos, prerrequisitos). No guarda notas ni datos personales: el avance real
 * se importa en el navegador y se queda en IndexedDB y en el espacio privado de Supabase.
 * Módulo puro (UMD): sirve en node:test y en el navegador sin bundler.
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = factory();
  } else {
    root.UNUMallaCurricular2024 = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Cifras impresas en el informe «Avance curricular» del Plan 2024-I.
  // Los cursos obligatorios listados suman 205; el informe imprime 203 como mínimo obligatorio.
  const PLAN_2024_META = {
    plan: "2024-I",
    escuela: "Ingeniería de Sistemas",
    universidad: "Universidad Nacional de Ucayali",
    ciclos: 10,
    creditosTotales: 209,
    minimoObligatorios: 203,
    minimoElectivos: 6,
    fuente: "Informe «Avance curricular» oficial de la UNU, Plan 2024-I"
  };

  // El plan reserva un electivo de 2 créditos en cada uno de los ciclos VIII, IX y X
  // (el informe los imprime como «ELECTIVO» sin código; se cubren con EEELE18..26).
  const CUPOS_ELECTIVOS_PLAN_2024 = [
    { ciclo: 8, nombre: "Electivo VIII", creditos: 2 },
    { ciclo: 9, nombre: "Electivo IX", creditos: 2 },
    { ciclo: 10, nombre: "Electivo X", creditos: 2 }
  ];

  // [codigo, nombre, créditos, prerrequisitos]
  const POR_CICLO = {
    1: [
      ["EEMA001", "Matemática I", 4, []],
      ["EGCOM01", "Comunicación", 3, []],
      ["EGFYL04", "Filosofía y Lógica", 2, []],
      ["EGMEU05", "Metodología del Estudio Universitario", 3, []],
      ["EGMTB02", "Matemática Básica", 3, []],
      ["EGPSC03", "Psicología", 3, []],
      ["ESDIC01", "Dibujo de Ingeniería Asistido por Computadora", 3, []]
    ],
    2: [
      ["EEEC004", "Ecología", 2, ["EGPSC03"]],
      ["EEFI003", "Física I", 4, ["EGMTB02"]],
      ["EEMA002", "Matemática II", 4, ["EEMA001"]],
      ["EGDFN07", "Defensa Nacional y Ciudadanía", 3, []],
      ["EGSEI08", "Sociología e Interculturalidad", 3, []],
      ["ESAED02", "Algoritmo y Estructura de Datos", 4, ["EGMTB02"]],
      ["ESIIS03", "Introducción a la Ingeniería de Sistemas", 2, []]
    ],
    3: [
      ["EEFI007", "Física II", 4, ["EEFI003"]],
      ["EELYD08", "Liderazgo y Desempeño", 3, ["EGSEI08"]],
      ["EEMA006", "Matemática III", 4, ["EEMA002"]],
      ["EEMD005", "Matemática Discreta", 2, ["ESAED02"]],
      ["EGESB06", "Estadística Básica", 3, ["EGMTB02"]],
      ["EGING09", "Inglés I", 1, []],
      ["ESEDA04", "Estructura de Datos Avanzados", 4, ["ESAED02"]]
    ],
    4: [
      ["EEED009", "Ecuaciones Diferenciales", 3, ["EEMA006"]],
      ["EEFI010", "Física III", 4, ["EEFI007"]],
      ["EGEAI16", "Estadística Aplicada a la Investigación", 4, ["EGESB06"]],
      ["EGING11", "Inglés II", 1, ["EGING09"]],
      ["EGMIC15", "Metodología de la Investigación Científica", 3, ["EGMEU05"]],
      ["ESMSB06", "Metodología de Sistemas Blandos", 3, ["ESIIS03"]],
      ["ESTDP05", "Técnicas de Programación", 4, ["ESEDA04"]]
    ],
    5: [
      ["EEIDO14", "Investigación de Operaciones I", 4, ["EEED009"]],
      ["EERS011", "Responsabilidad Social I", 2, []],
      ["EESDI13", "Sistemas Digitales", 3, ["EEFI010"]],
      ["EGING13", "Inglés III", 1, ["EGING11"]],
      ["EGTIC10", "Tecnologías de las Informaciones y Comunicaciones", 1, []],
      ["ESADS08", "Análisis de Sistemas", 3, ["ESMSB06"]],
      ["ESBDD09", "Modelamiento y Administración de Base de Datos", 3, ["ESTDP05"]],
      ["ESPOO07", "Programación Orientada a Objetos I", 4, ["ESTDP05"]]
    ],
    6: [
      ["EEIDO15", "Investigación de Operaciones II", 4, ["EEIDO14"]],
      ["EERS012", "Responsabilidad Social II", 2, ["EERS011"]],
      ["EGIAG12", "Introducción a la Administración y Gestión Empresarial", 3, []],
      ["EGING14", "Inglés IV", 1, ["EGING13"]],
      ["ESDDS12", "Diseño de Sistemas", 4, ["ESADS08"]],
      ["ESIDM11", "Ingeniería de Métodos", 3, ["EEIDO14"]],
      ["ESPOO10", "Programación Orientada a Objetos II", 4, ["ESPOO07"]]
    ],
    7: [
      ["EELOG17", "Logística", 2, ["ESIDM11"]],
      ["EEMNU16", "Métodos Numéricos", 3, ["EEIDO15"]],
      ["ESDDS15", "Dinámica de Sistemas", 3, ["ESMSB06"]],
      ["ESIDS13", "Ingeniería de Software", 4, ["ESDDS12"]],
      ["ESMIC16", "Microcontroladores", 3, ["EESDI13"]],
      ["ESPPP17", "Práctica Pre Profesional I", 2, []],
      ["ESSIO14", "Sistemas Operativos", 3, ["EESDI13"]]
    ],
    8: [
      ["ESDIN20", "Derecho Informático", 2, []],
      ["ESDSS23", "Desarrollo de Soluciones en Software Libre", 3, ["ESDDS12"]],
      ["ESFEP21", "Formulación y Evaluación de Proyectos", 3, ["EELOG17"]],
      ["ESMSS22", "Modelos y Simulación de Sistemas", 3, ["ESDDS15"]],
      ["ESPPP24", "Práctica Pre Profesional II", 2, ["ESPPP17"]],
      ["ESSDI19", "Sistemas Distribuidos", 3, ["ESSIO14"]],
      ["ESTDD18", "Taller de Desarrollo", 2, ["ESPOO10"]]
    ],
    9: [
      ["ESADS26", "Administración de Servidores", 3, []],
      ["ESGPI29", "Gestión de Proyectos Informáticos", 3, ["ESFEP21"]],
      ["ESNEL25", "Negocios Electrónicos", 2, ["ESDSS23"]],
      ["ESPIS28", "Proyectos en Ingeniería de Sistemas", 3, ["ESMSS22"]],
      ["ESRYT27", "Redes y Telecomunicaciones", 3, ["ESMIC16"]],
      ["ESTES30", "Tesis I", 4, ["EGMIC15"]]
    ],
    10: [
      ["ESACS35", "Administración de la Calidad de Software", 2, ["ESPIS28"]],
      ["ESASI34", "Auditoría y Seguridad Informática", 3, ["ESDIN20"]],
      ["ESIAS32", "Inteligencia Artificial y Sistemas Expertos", 4, ["ESMSS22"]],
      ["ESPES33", "Planeamiento Estratégico de Sistemas de Información", 3, ["ESGPI29"]],
      ["ESRRN31", "Rediseño y Reingeniería de Negocios", 2, ["ESNEL25"]],
      ["ESTDI37", "Trabajo de Investigación", 3, []],
      ["ESTES36", "Tesis II", 4, ["ESTES30"]]
    ]
  };

  // Electivos (EEELE18..26) y extracurriculares (AEX1..2, sin créditos en el plan).
  // Los nombres de EEELE21 y EEELE24 aparecen cortados en el informe oficial.
  const ELECTIVOS = [
    ["EEELE18", "Arquitectura del Computador", 2, []],
    ["EEELE19", "Mypes", 2, []],
    ["EEELE20", "Gestión Financiera", 2, []],
    ["EEELE21", "Automatización y Control de…", 2, ["ESIDM11"]],
    ["EEELE22", "Ingeniería Web", 2, ["ESDSS23"]],
    ["EEELE23", "Computación Móvil", 2, ["ESIDS13"]],
    ["EEELE24", "Tópicos Avanzados en…", 2, ["ESMSS22"]],
    ["EEELE25", "Inteligencia de Negocios", 2, ["ESNEL25"]],
    ["EEELE26", "Redes Neuronales", 2, ["ESRYT27"]]
  ];
  const EXTRACURRICULARES = [
    ["AEX1", "Arte I", 0, []],
    ["AEX2", "Deporte I", 0, []]
  ];

  const CURSOS_PLAN_2024 = [];
  Object.keys(POR_CICLO).forEach((ciclo) => {
    POR_CICLO[ciclo].forEach(([codigo, nombre, creditos, prerequisitos]) => {
      const curso = { codigo, nombre, ciclo: Number(ciclo), creditos, tipo: "O", prerequisitos };
      if (codigo === "ESTDI37") curso.nuevoEn2024 = true;
      CURSOS_PLAN_2024.push(curso);
    });
  });
  ELECTIVOS.forEach(([codigo, nombre, creditos, prerequisitos]) => {
    CURSOS_PLAN_2024.push({ codigo, nombre, ciclo: null, creditos, tipo: "E", prerequisitos });
  });
  EXTRACURRICULARES.forEach(([codigo, nombre, creditos, prerequisitos]) => {
    CURSOS_PLAN_2024.push({ codigo, nombre, ciclo: null, creditos, tipo: "AE", prerequisitos });
  });

  // Diferencia informativa con el Plan 2017: el 2024-I agrega un curso en el ciclo X.
  const PLAN_2017_VS_2024_DIFF = {
    agregadosEn2024: [
      { codigo: "ESTDI37", nombre: "Trabajo de Investigación", ciclo: 10, creditos: 3 }
    ],
    nota: "El Plan 2024-I agrega Trabajo de Investigación (ESTDI37, 3 créditos) en el ciclo X."
  };

  const ESTADOS_APROBADOS = ["APROB", "EQUIV"];

  function esAprobado(estado) {
    return ESTADOS_APROBADOS.indexOf(estado) !== -1;
  }

  function estadoDe(codigo, estadosMap) {
    const reg = estadosMap && estadosMap[codigo];
    return reg && reg.estado ? reg.estado : "PEND";
  }

  /**
   * Cursos aún no aprobados cuyos prerrequisitos ya están aprobados.
   * @returns {string[]} códigos
   */
  function listarDesbloqueados(cursos, estadosMap) {
    return (cursos || CURSOS_PLAN_2024)
      .filter((c) => c.tipo !== "AE" && !esAprobado(estadoDe(c.codigo, estadosMap)))
      .filter((c) => c.prerequisitos.every((p) => esAprobado(estadoDe(p, estadosMap))))
      .map((c) => c.codigo);
  }

  /**
   * Resumen de avance para los KPIs de la pestaña Malla.
   * @param {Array} cursos Catálogo (por defecto CURSOS_PLAN_2024)
   * @param {Record<string, {estado: string, nota?: number}>} estadosMap Avance importado por código
   */
  function calcularResumenMalla(cursos, estadosMap) {
    const lista = Array.isArray(cursos) && cursos.length ? cursos : CURSOS_PLAN_2024;
    const mapa = estadosMap || {};
    const r = {
      creditosTotales: PLAN_2024_META.creditosTotales,
      creditosAprobados: 0,
      creditosEnCurso: 0,
      creditosPendientes: 0,
      cursosAprobados: 0,
      cursosEnCurso: 0,
      cursosPendientes: 0,
      cursosDesaprobados: 0,
      porcentaje: 0,
      promedioPonderado: null,
      desbloqueados: []
    };
    let suma = 0;
    let creditosConNota = 0;
    lista.forEach((c) => {
      if (c.tipo === "AE") return;
      const estado = estadoDe(c.codigo, mapa);
      if (esAprobado(estado)) {
        r.cursosAprobados += 1;
        r.creditosAprobados += c.creditos;
        const nota = mapa[c.codigo] && mapa[c.codigo].nota;
        if (estado === "APROB" && typeof nota === "number" && nota > 0) {
          suma += nota * c.creditos;
          creditosConNota += c.creditos;
        }
      } else if (estado === "CURSANDO") {
        r.cursosEnCurso += 1;
        r.creditosEnCurso += c.creditos;
      } else if (estado === "DESAP") {
        r.cursosDesaprobados += 1;
        r.cursosPendientes += 1;
      } else {
        r.cursosPendientes += 1;
      }
    });
    // Sobre los créditos del plan, no sobre el catálogo: de los 9 electivos solo se exigen 3.
    r.creditosPendientes = Math.max(0, r.creditosTotales - r.creditosAprobados - r.creditosEnCurso);
    r.porcentaje = Math.min(100, Math.round((r.creditosAprobados / r.creditosTotales) * 100));
    r.promedioPonderado = creditosConNota > 0 ? Math.round((suma / creditosConNota) * 100) / 100 : null;
    r.desbloqueados = listarDesbloqueados(lista, mapa);
    return r;
  }

  /**
   * Cadena de dependencias de un curso.
   * - directos / transitivos: cursos que se bloquean si este no se aprueba.
   * - prerequisitos: lo que hay que aprobar antes (directos y transitivos).
   * @returns {{ codigo: string, directos: string[], transitivos: string[], todos: string[],
   *   prerequisitos: { directos: string[], transitivos: string[], todos: string[] } }}
   */
  function obtenerCadenaDesbloqueo(codigo, cursos) {
    const lista = Array.isArray(cursos) && cursos.length ? cursos : CURSOS_PLAN_2024;
    const porCodigo = new Map(lista.map((c) => [c.codigo, c]));
    const dependientes = new Map();
    lista.forEach((c) => {
      c.prerequisitos.forEach((p) => {
        if (!dependientes.has(p)) dependientes.set(p, []);
        dependientes.get(p).push(c.codigo);
      });
    });

    function recorrer(inicio, vecinos) {
      const directos = vecinos(inicio).slice();
      const visto = new Set(directos);
      const transitivos = [];
      let frontera = directos.slice();
      while (frontera.length) {
        const siguiente = [];
        frontera.forEach((cod) => {
          vecinos(cod).forEach((v) => {
            if (v !== inicio && !visto.has(v)) {
              visto.add(v);
              transitivos.push(v);
              siguiente.push(v);
            }
          });
        });
        frontera = siguiente;
      }
      return { directos, transitivos, todos: directos.concat(transitivos) };
    }

    const bloquea = recorrer(codigo, (cod) => dependientes.get(cod) || []);
    const requiere = recorrer(codigo, (cod) => (porCodigo.get(cod) ? porCodigo.get(cod).prerequisitos : []));
    return {
      codigo,
      directos: bloquea.directos,
      transitivos: bloquea.transitivos,
      todos: bloquea.todos,
      prerequisitos: requiere
    };
  }

  return {
    PLAN_2024_META,
    CUPOS_ELECTIVOS_PLAN_2024,
    CURSOS_PLAN_2024,
    PLAN_2017_VS_2024_DIFF,
    calcularResumenMalla,
    obtenerCadenaDesbloqueo,
    listarDesbloqueados
  };
});
