const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const {
  PLAN_2024_META,
  CUPOS_ELECTIVOS_PLAN_2024,
  CURSOS_PLAN_2024,
  PLAN_2017_VS_2024_DIFF,
  calcularResumenMalla,
  obtenerCadenaDesbloqueo,
  listarDesbloqueados
} = require('../lib/mallaCurricular2024');
const {
  parsearAvanceCurricularTexto,
  parsearMallaJson,
  parsearImportacionMalla,
  construirExportacionMalla,
  extraerTextoPdf
} = require('../lib/mallaParser');

const obligatorios = CURSOS_PLAN_2024.filter((c) => c.tipo === 'O');

test('Plan 2024-I: 10 ciclos sin códigos duplicados y con prerrequisitos que existen', () => {
  const codigos = CURSOS_PLAN_2024.map((c) => c.codigo);
  assert.equal(new Set(codigos).size, codigos.length, 'códigos duplicados');
  for (let ciclo = 1; ciclo <= 10; ciclo++) {
    assert.ok(obligatorios.some((c) => c.ciclo === ciclo), `ciclo ${ciclo} vacío`);
  }
  assert.equal(PLAN_2024_META.ciclos, 10);
  const existentes = new Set(codigos);
  for (const c of CURSOS_PLAN_2024) {
    for (const p of c.prerequisitos) assert.ok(existentes.has(p), `${c.codigo} exige ${p} que no existe`);
    assert.ok(Number.isInteger(c.creditos) && c.creditos >= 0);
  }
  // Un prerrequisito siempre está en un ciclo anterior (o es electivo)
  for (const c of obligatorios) {
    for (const p of c.prerequisitos) {
      const pre = CURSOS_PLAN_2024.find((x) => x.codigo === p);
      assert.ok(pre.ciclo < c.ciclo, `${c.codigo} (ciclo ${c.ciclo}) exige ${p} (ciclo ${pre.ciclo})`);
    }
  }
});

test('Plan 2024-I: obligatorios + electivos mínimos cubren los 209 créditos', () => {
  const obligatorio = obligatorios.reduce((s, c) => s + c.creditos, 0);
  assert.equal(PLAN_2024_META.creditosTotales, 209);
  assert.equal(obligatorio, 205);
  assert.ok(obligatorio + PLAN_2024_META.minimoElectivos >= 209);
  assert.equal(CUPOS_ELECTIVOS_PLAN_2024.length, 3);
  assert.equal(CUPOS_ELECTIVOS_PLAN_2024.reduce((s, c) => s + c.creditos, 0), PLAN_2024_META.minimoElectivos);
});

test('Plan 2024-I: 9 electivos EEELE18..26, 2 extracurriculares y ESTDI37 en el ciclo X', () => {
  const electivos = CURSOS_PLAN_2024.filter((c) => c.tipo === 'E').map((c) => c.codigo);
  assert.deepEqual(electivos, ['EEELE18', 'EEELE19', 'EEELE20', 'EEELE21', 'EEELE22', 'EEELE23', 'EEELE24', 'EEELE25', 'EEELE26']);
  assert.deepEqual(CURSOS_PLAN_2024.filter((c) => c.tipo === 'AE').map((c) => c.codigo), ['AEX1', 'AEX2']);
  const tdi = CURSOS_PLAN_2024.find((c) => c.codigo === 'ESTDI37');
  assert.equal(tdi.ciclo, 10);
  assert.equal(tdi.creditos, 3);
  assert.equal(tdi.nuevoEn2024, true);
  assert.deepEqual(PLAN_2017_VS_2024_DIFF.agregadosEn2024.map((c) => c.codigo), ['ESTDI37']);
});

test('El código público no contiene notas ni datos personales', () => {
  for (const archivo of ['lib/mallaCurricular2024.js', 'lib/mallaParser.js']) {
    const texto = fs.readFileSync(path.join(__dirname, '..', archivo), 'utf8');
    // Patrones genéricos (sin nombres reales): DNI/código de 8-10 dígitos y correos no deben vivir en el repo público.
    assert.doesNotMatch(texto, /\d{8,10}/, `${archivo}: número largo (DNI/código)`);
    assert.doesNotMatch(texto, /[\w.-]+@[\w-]+\.[\w.]+/, `${archivo}: correo`);
  }
  for (const c of CURSOS_PLAN_2024) {
    assert.equal('nota' in c, false);
    assert.equal('estado' in c, false);
  }
});

test('obtenerCadenaDesbloqueo(EEIDO14) lista directos y dependientes transitivos', () => {
  const cadena = obtenerCadenaDesbloqueo('EEIDO14', CURSOS_PLAN_2024);
  assert.deepEqual([...cadena.directos].sort(), ['EEIDO15', 'ESIDM11']);
  for (const cod of ['EELOG17', 'EEMNU16', 'ESFEP21', 'ESGPI29', 'ESPES33']) {
    assert.ok(cadena.transitivos.includes(cod), `falta ${cod}`);
  }
  assert.equal(cadena.directos.some((c) => cadena.transitivos.includes(c)), false);
  assert.deepEqual(cadena.todos, [...cadena.directos, ...cadena.transitivos]);
  // Hacia atrás: EEIDO14 exige EEED009 → EEMA006 → EEMA002 → EEMA001
  assert.deepEqual(cadena.prerequisitos.directos, ['EEED009']);
  assert.deepEqual(cadena.prerequisitos.transitivos, ['EEMA006', 'EEMA002', 'EEMA001']);
  assert.deepEqual(obtenerCadenaDesbloqueo('ESTDI37', CURSOS_PLAN_2024).todos, []);
});

test('calcularResumenMalla suma créditos por estado y detecta cursos desbloqueados', () => {
  const estados = {
    EEMA001: { estado: 'APROB', nota: 14 },
    EGMTB02: { estado: 'EQUIV', nota: 15 },
    EGPSC03: { estado: 'APROB', nota: 12 },
    EEMA002: { estado: 'CURSANDO' },
    EEEC004: { estado: 'DESAP', nota: 8 }
  };
  const r = calcularResumenMalla(CURSOS_PLAN_2024, estados);
  assert.equal(r.creditosAprobados, 4 + 3 + 3);
  assert.equal(r.cursosAprobados, 3);
  assert.equal(r.creditosEnCurso, 4);
  assert.equal(r.cursosEnCurso, 1);
  assert.equal(r.cursosDesaprobados, 1);
  assert.equal(r.creditosTotales, 209);
  assert.equal(r.porcentaje, Math.round((10 / 209) * 100));
  // Promedio ponderado solo con APROB con nota: (14*4 + 12*3) / 7
  assert.equal(r.promedioPonderado, Math.round(((14 * 4 + 12 * 3) / 7) * 100) / 100);
  // EEFI003 exige EGMTB02 (equivalente = aprobado): queda desbloqueado; EEMA006 aún no
  assert.ok(r.desbloqueados.includes('EEFI003'));
  assert.ok(!r.desbloqueados.includes('EEMA006'));
  assert.ok(!r.desbloqueados.includes('EEMA001'));
  assert.deepEqual(listarDesbloqueados(CURSOS_PLAN_2024, {}).slice(0, 3), ['EEMA001', 'EGCOM01', 'EGFYL04']);
  assert.equal(calcularResumenMalla(CURSOS_PLAN_2024, {}).promedioPonderado, null);
});

/* ---------- Parser: textos con datos inventados (no son notas reales) ---------- */

const TEXTO_COMPACTO = [
  'AVANCE CURRICULAR 1 2dePágina:',
  'NOMBRE DE CURSO CRED ESTADOPERIODONOTANVTC SECCCODIGO PRE-REQUISITO OBSERVACIONES',
  'PRIMER CICLO',
  'O APROB2022-IMATEMATICA I 4 2 14,00EEMA001',
  'O EQUIV2021-ICOMUNICACION 3 1 13,00 EQUIVALENTE CONEGCOM01',
  'SEGUNDO CICLO',
  'O B APROB2024-IIMATEMATICA II 4 2 12,00EEMA002 EEMA001(MATEMATICA II)',
  'O APROB2022-IIINGLES II 1 1 15,00EGING11 EGING09(INGLES II)',
  'O APROB2022-IINGLES I 1 1 16,00EGING09',
  'QUINTO CICLO',
  'O A DESAP2026-IINVESTIGACION DE OPERACIONES I 4 1 0,00EEIDO14 EEED009(INVESTIGACION DE',
  'SEXTO CICLO',
  'O PENDINVESTIGACION DE OPERACIONES II 4 0 0,00EEIDO15 EEIDO14(INVESTIGACION DE',
  'OCTAVO CICLO',
  'O PENDELECTIVO   VIII 2 0 0,00EEELE',
  'DECIMO CICLO',
  'O PENDTRABAJO DE INVESTIGACION 3 0 0,00ESTDI37',
  'CURSOS ELECTIVOS',
  'E A APROB2025-IIARQUITECTURA DEL COMPUTADOR 2 1 11,00EEELE18',
  'AE B APROB2025-IDEPORTE I null 1 13,00AEX2',
  'EN EL 2026-I',
  '12.500'
].join('\n');

test('parsearAvanceCurricularTexto lee el formato compacto del AVANCE CURRICULAR', () => {
  const { cursos, metadata } = parsearAvanceCurricularTexto(TEXTO_COMPACTO);
  assert.deepEqual(cursos.EEMA001, { estado: 'APROB', nota: 14, periodo: '2022-I' });
  assert.deepEqual(cursos.EGCOM01, { estado: 'EQUIV', nota: 13, periodo: '2021-I' });
  assert.deepEqual(cursos.EEMA002, { estado: 'APROB', nota: 12, periodo: '2024-II' });
  // Nombres que empiezan con IN: el periodo conserva sus «I» correctas
  assert.equal(cursos.EGING11.periodo, '2022-II');
  assert.equal(cursos.EGING09.periodo, '2022-I');
  assert.deepEqual(cursos.EEIDO14, { estado: 'DESAP', nota: 0, periodo: '2026-I' });
  assert.deepEqual(cursos.EEIDO15, { estado: 'PEND' });
  assert.deepEqual(cursos.ESTDI37, { estado: 'PEND' });
  assert.equal(cursos.EEELE18.estado, 'APROB');
  assert.equal(cursos.AEX2.estado, 'APROB');
  assert.equal(Object.keys(cursos).includes('EEELE'), false, 'el electivo sin código se ignora');
  assert.equal(metadata.tipo, 'avance');
  assert.equal(metadata.periodo, '2026-I');
  assert.equal(metadata.promedio, 12.5);
  assert.equal(metadata.creditosAprobados, 4 + 3 + 4 + 1 + 1 + 2);
});

test('parsearAvanceCurricularTexto lee el orden visual de columnas (pdf.js, copiar y pegar)', () => {
  const visual = [
    'AVANCE CURRICULAR',
    'CODIGO NOMBRE DE CURSO CRED PRE-REQUISITO TC SECC NV NOTA PERIODO ESTADO OBSERVACIONES',
    'EEMA001 MATEMATICA I 4 O 2 14,00 2022-I APROB',
    'EGCOM01 COMUNICACION 3 O 1 13,00 2021-I EQUIV EQUIVALENTE CON',
    'EEMA002 MATEMATICA II 4 EEMA001(MATEMATICA II) O B 2 12,00 2024-II APROB',
    'EEIDO14 INVESTIGACION DE OPERACIONES I 4 EEED009(INVESTIGACION DE O A 1 0,00 2026-I DESAP',
    'EEIDO15 INVESTIGACION DE OPERACIONES II 4 EEIDO14(INVESTIGACION DE O 0 0,00 PEND',
    'EEELE18 ARQUITECTURA DEL COMPUTADOR 2 E A 1 11,00 2025-II APROB',
    'AEX1 ARTE I null AE A 1 14,00 2025-I APROB'
  ].join('\n');
  const { cursos, metadata } = parsearAvanceCurricularTexto(visual);
  assert.deepEqual(cursos.EEMA001, { estado: 'APROB', nota: 14, periodo: '2022-I' });
  assert.deepEqual(cursos.EGCOM01, { estado: 'EQUIV', nota: 13, periodo: '2021-I' });
  assert.deepEqual(cursos.EEMA002, { estado: 'APROB', nota: 12, periodo: '2024-II' });
  assert.deepEqual(cursos.EEIDO14, { estado: 'DESAP', nota: 0, periodo: '2026-I' });
  assert.deepEqual(cursos.EEIDO15, { estado: 'PEND' });
  assert.equal(cursos.EEELE18.estado, 'APROB');
  assert.equal(cursos.AEX1.estado, 'APROB');
  assert.equal(metadata.filas, 7);
  assert.equal(metadata.creditosAprobados, 4 + 3 + 4 + 2);
});

test('parsearAvanceCurricularTexto marca CURSANDO con la BOLETA DE MATRICULA sin pisar aprobados', () => {
  const boleta = [
    'BOLETA DE MATRICULA 2026-II',
    'CURSO NOMBRE CICLO CRED ESTAD GRUPO',
    'ESPPP24 PRACTICA PRE PROFESIONAL II 08 2 P A',
    'ESMSS22 MODELOS Y SIMULACION DE SISTEMAS 08 3 P A',
    'EEMA001 MATEMATICA I 01 4 P A',
    'Total de Cursos: ESMSS22 Total de Créditos: 9'
  ].join('\n');
  const solo = parsearAvanceCurricularTexto(boleta);
  assert.deepEqual(solo.cursos.ESPPP24, { estado: 'CURSANDO', periodo: '2026-II' });
  assert.equal(solo.metadata.tipo, 'matricula');
  assert.equal(solo.metadata.periodo, '2026-II');

  const mixto = parsearAvanceCurricularTexto(TEXTO_COMPACTO + '\n' + boleta);
  assert.equal(mixto.metadata.tipo, 'mixto');
  assert.equal(mixto.cursos.EEMA001.estado, 'APROB', 'un aprobado no vuelve a CURSANDO');
  assert.equal(mixto.cursos.ESMSS22.estado, 'CURSANDO');
});

test('parsearAvanceCurricularTexto devuelve tipo desconocido con texto ajeno', () => {
  const r = parsearAvanceCurricularTexto('hola mundo\notra línea');
  assert.deepEqual(r.cursos, {});
  assert.equal(r.metadata.tipo, 'desconocido');
});

test('JSON: importa, valida estados y se puede exportar sin datos personales', () => {
  const json = JSON.stringify({
    cursos: {
      EEMA001: { estado: 'APROB', nota: 14, periodo: '2022-I' },
      EEMA002: { estado: 'INVENTADO', nota: 10 },
      'no-codigo': { estado: 'APROB' },
      EEIDO14: { estado: 'DESAP', nota: 99 }
    }
  });
  const { cursos, metadata } = parsearImportacionMalla(json);
  assert.deepEqual(Object.keys(cursos).sort(), ['EEIDO14', 'EEMA001']);
  assert.equal('nota' in cursos.EEIDO14, false, 'nota fuera de 0..20 se descarta');
  assert.equal(metadata.tipo, 'json');
  assert.equal(parsearMallaJson('{roto').metadata.error.length > 0, true);

  const exportado = construirExportacionMalla([
    { codigo: 'EEMA001', estado: 'APROB', nota: 14, periodo: '2022-I', nombre: 'ignorado' },
    { codigo: 'XX', estado: 'RARO' }
  ]);
  assert.deepEqual(exportado, {
    app: 'UNUmbral', tipo: 'malla_progreso', version: 1, plan: '2024-I',
    cursos: { EEMA001: { estado: 'APROB', nota: 14, periodo: '2022-I' } }
  });
  assert.deepEqual(parsearMallaJson(JSON.stringify(exportado)).cursos, exportado.cursos);
});

/* ---------- PDF: extractor mínimo ---------- */

function crearPdfSintetico(paginas) {
  const partes = ['%PDF-1.4\n'];
  paginas.forEach((filas, i) => {
    const contenido = ['BT'];
    filas.forEach(({ x, y, texto }) => {
      contenido.push(`1 0 0 1 ${x} ${y} Tm /F1 7 Tf (${texto}) Tj`);
    });
    contenido.push('ET');
    const comprimido = zlib.deflateSync(Buffer.from(contenido.join('\n'), 'latin1'));
    partes.push(`${i + 1} 0 obj\n<< /Filter /FlateDecode /Length ${comprimido.length} >>\nstream\n`);
    partes.push(comprimido);
    partes.push('\nendstream\nendobj\n');
  });
  return new Uint8Array(Buffer.concat(partes.map((p) => (typeof p === 'string' ? Buffer.from(p, 'latin1') : p))));
}

test('extraerTextoPdf reconstruye filas por posición y el parser lee el resultado', () => {
  const columnas = (y, codigo, nombre, cred, tc, nv, nota, periodo, estado) => [
    { x: 36, y, texto: codigo }, { x: 90, y, texto: nombre }, { x: 250, y, texto: cred },
    { x: 330, y, texto: tc }, { x: 370, y, texto: nv }, { x: 390, y, texto: nota },
    { x: 430, y, texto: periodo }, { x: 480, y, texto: estado }
  ];
  const pdf = crearPdfSintetico([
    [
      { x: 36, y: 780, texto: 'AVANCE CURRICULAR' },
      ...columnas(700, 'EEMA001', 'MATEMATICA I', '4', 'O', '2', '14,00', '2022-I', 'APROB'),
      // Fila en otro orden dentro del flujo (el extractor ordena por y y luego x)
      ...columnas(690, 'EGING09', 'INGLES I', '1', 'O', '1', '15,00', '2022-I', 'APROB').reverse()
    ],
    [
      ...columnas(700, 'EEIDO14', 'INVESTIGACION DE OPERACIONES I', '4', 'O', '1', '0,00', '2026-I', 'DESAP'),
      { x: 36, y: 680, texto: 'Revisi\\363n \\(demo\\)' }
    ]
  ]);
  const pako = require('../lib/pako.min.js');
  const texto = extraerTextoPdf(pdf, (d) => pako.inflate(d));
  assert.match(texto, /^AVANCE CURRICULAR$/m);
  assert.match(texto, /EEMA001 MATEMATICA I 4 O 2 14,00 2022-I APROB/);
  assert.match(texto, /Revisión \(demo\)/, 'escapes octales y paréntesis');
  const { cursos } = parsearAvanceCurricularTexto(texto);
  assert.deepEqual(cursos.EEMA001, { estado: 'APROB', nota: 14, periodo: '2022-I' });
  assert.deepEqual(cursos.EGING09, { estado: 'APROB', nota: 15, periodo: '2022-I' });
  assert.deepEqual(cursos.EEIDO14, { estado: 'DESAP', nota: 0, periodo: '2026-I' });
  assert.equal(extraerTextoPdf(new Uint8Array(Buffer.from('no es un pdf')), (d) => pako.inflate(d)), '');
});
