import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { collectPages } from '../src/lib/collectPages.ts';
import { requestNextStep } from '../src/lib/requestNextStep.ts';

test('A request beyond the first 100 remains in selectors and history', async () => {
  const pages = [];
  const rows = await collectPages(async (page) => {
    pages.push(page);
    return { data: page === 1 ? Array.from({ length: 100 }, (_, i) => i + 1) : [101], last_page: 2 };
  });
  assert.deepEqual(pages, [1, 2]);
  assert.equal(rows.length, 101);
  assert.equal(rows[100], 101);
});

test('A failed second page is reported instead of returning an incomplete list', async () => {
  await assert.rejects(collectPages(async (page) => {
    if (page === 2) throw new Error('Sin conexión');
    return { data: [1], last_page: 2 };
  }), /Sin conexión/);
});

test('Driver rejection asks for reassignment, while a closed trip does not ask for departure', () => {
  assert.match(requestNextStep({ status: 'aprobada', route_sheet: { driver_response: 'rechazado', trip_status: 'programado' } }), /reasignar/);
  assert.match(requestNextStep({ status: 'aprobada', route_sheet: { driver_response: 'aceptado', trip_status: 'finalizado' } }), /finalizado/);
  assert.match(requestNextStep({ status: 'rechazada_gerencia' }), /rechazada/);
  assert.match(requestNextStep({ status: 'cancelada' }), /cancelada/);
  assert.match(requestNextStep({ status: 'pendiente_gerencia' }), /Gerencia/);
  assert.match(requestNextStep({ status: 'aprobada', route_sheet: { driver_response: 'aceptado', trip_status: 'programado' } }), /taller.*inspección/);
  assert.match(requestNextStep({ status: 'en_ruta', route_sheet: { trip_status: 'en_ruta' } }), /taller.*llegada/);
  assert.match(requestNextStep({ status: 'aprobada', route_sheet: { trip_status: 'pendiente_feedback' } }), /Secretaría.*cierre/);
});

test('Input keeps external instructions, its hint and field error associated for assistive technology', () => {
  const source = readFileSync(new URL('../src/components/Input.tsx', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } });
  const module = { exports: {} };
  const localRequire = createRequire(new URL('../package.json', import.meta.url));
  vm.runInNewContext(outputText, { exports: module.exports, module, require: localRequire });
  const html = renderToStaticMarkup(React.createElement(module.exports.default, {
    id: 'occupants', label: 'Ocupantes', required: true, hint: 'Máximo 80', error: 'Revise el total', 'aria-describedby': 'form-instructions',
  }));
  assert.match(html, /aria-describedby="form-instructions occupants-hint occupants-error"/);
  assert.match(html, /aria-invalid="true"/);
  assert.match(html, /required=""/);
  assert.match(html, /for="occupants"/);
});

test('Approved request counters include actual backend statuses and exclude closed requests', async () => {
  const { isApprovedActiveRequestStatus } = await import('../src/lib/requestStatus.ts');
  assert.equal(isApprovedActiveRequestStatus('aprobada'), true);
  assert.equal(isApprovedActiveRequestStatus('autorizada_secretaria'), true);
  assert.equal(isApprovedActiveRequestStatus('finalizada'), false);
  assert.equal(isApprovedActiveRequestStatus('rechazada'), false);
  assert.equal(isApprovedActiveRequestStatus('pendiente_secretaria'), false);
});

test('Editing a profile preserves provisional IDs and sends no role, status or password changes', async () => {
  const { userProfileChanges } = await import('../src/features/admin/UserProfile.ts');
  const user = { first_name: 'Ana', last_name: 'Pérez', email: 'ana@example.invalid', national_id: 'PRV0000001', job_title: 'Docente', faculty_institution: '', roles: [{ name: 'docente' }], is_active: true };
  const form = { first_name: '  Ana María  ', last_name: 'Pérez', email: 'ana@example.invalid', national_id: '', job_title: 'Docente', faculty_institution: '' };
  assert.deepEqual(userProfileChanges(user, form), { first_name: 'Ana María' });
  assert.deepEqual(userProfileChanges(user, { ...form, first_name: 'Ana', faculty_institution: '  Ingeniería  ' }), { faculty_institution: 'Ingeniería' });
});

test('Profile editor displays actual names and preserves provisional identity as optional', () => {
  const localRequire = createRequire(new URL('../package.json', import.meta.url));
  const source = readFileSync(new URL('../src/features/admin/components/UserEditModal.tsx', import.meta.url), 'utf8');
  const inputSource = readFileSync(new URL('../src/components/Input.tsx', import.meta.url), 'utf8');
  const compile = (text, require) => {
    const { outputText } = ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } });
    const module = { exports: {} };
    vm.runInNewContext(outputText, { exports: module.exports, module, require });
    return module.exports;
  };
  const Input = compile(inputSource, localRequire).default;
  const Editor = compile(source, id => {
    if (id === '@/components/Input') return { __esModule: true, default: Input };
    if (id === '@/components/Modal') return { __esModule: true, default: ({ children }) => React.createElement('div', null, children) };
    if (id === '@/components/Button') return { __esModule: true, default: 'button' };
    if (id.startsWith('../')) return {};
    return localRequire(id);
  }).default;
  const user = { id: 1, name: 'Ana Pérez', first_name: 'Ana', last_name: 'Pérez', email: 'ana@example.invalid', national_id: 'PRV0000001', job_title: 'Docente', faculty_institution: '', roles: [{ name: 'responsable_facultad' }], is_active: true };
  const html = renderToStaticMarkup(React.createElement(Editor, { user, onClose() {}, onSaved() {} }));
  assert.match(html, /name="first_name"[^>]*value="Ana"/);
  assert.match(html, /name="last_name"[^>]*value="Pérez"/);
  const identity = html.match(/<input[^>]*id="edit-national-id"[^>]*>/)[0];
  assert.doesNotMatch(identity, /required=/);
  const faculty = html.match(/<input[^>]*id="edit-faculty"[^>]*>/)[0];
  assert.match(faculty, /required=""/);
  assert.doesNotMatch(html, /type="password"/);
});

test('A blocked resource still shows its assignment and a working traceability link', () => {
  const localRequire = createRequire(new URL('../package.json', import.meta.url));
  const compile = (url, require) => {
    const source = readFileSync(new URL(url, import.meta.url), 'utf8');
    const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } });
    const module = { exports: {} };
    vm.runInNewContext(outputText, { exports: module.exports, module, require });
    return module.exports;
  };
  const date = compile('../src/lib/datetime.ts', localRequire);
  const labels = compile('../src/lib/labels.ts', localRequire);
  const component = compile('../src/features/transport/components/ResourceAssignments.tsx', id => {
    if (id === 'react-router-dom') return { Link: ({ to, children, ...props }) => React.createElement('a', { ...props, href: to }, children) };
    if (id === '@/lib/datetime') return date;
    if (id === '@/lib/labels') return labels;
    return localRequire(id);
  }).default;
  const assignments = [{ request_id: 5, route_sheet_id: 4, trip_status: 'programado', driver_response: 'aceptado', driver_name: 'Luis Moreira', vehicle_plate: 'MBA-1234', origin: 'MANTA', destination: 'QUITO', departure_date: '2027-02-10', departure_time: '08:00', return_date: '2027-02-11', return_time: '17:00' }];
  const render = resource => renderToStaticMarkup(React.createElement(component, { assignments, resource, unavailable: true }));
  const vehicle = render('vehicle');
  assert.match(vehicle, /Luis Moreira/);
  assert.match(vehicle, /Solicitud #5/);
  assert.match(vehicle, /Programado/);
  assert.match(vehicle, /10\/02\/2027 · 08:00/);
  assert.match(vehicle, /href="\/app\/secretaria\/flujo\?id=5"/);
  assert.doesNotMatch(vehicle, /disabled/);
  assert.match(render('driver'), /MBA-1234/);
  const empty = renderToStaticMarkup(React.createElement(component, { assignments: [], resource: 'vehicle', unavailable: true }));
  assert.match(empty, /No hay una hoja de ruta sin cerrar/);
});
