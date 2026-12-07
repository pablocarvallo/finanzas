// Pruebas de los cálculos de Finanzas. Correr con: TZ=America/Santiago node --test pruebas/*.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../calculos.js';

const cuentas = () => JSON.parse(JSON.stringify(F.PLANTILLAS['cuentas.json']));
const aplicarTodos = (r, archivos) => {
  for (const { archivo, cambio } of r.cambios) archivos[archivo] = F.aplicar(archivo, archivos[archivo], cambio);
  return archivos;
};
const movsDe = (a) => Object.keys(a).filter((k) => k.startsWith('movimientos/')).flatMap((k) => a[k]);

test('FAN: saldo desde el ajuste, con la misma clave de los avisos y sin otras cuentas', () => {
  const r = F.leerRespaldo(JSON.stringify({ app: 'fan', v: 1, cuenta: { amount: 500000, at: '2026-11-01T10:00', ignored: [], acct: '4018' }, movimientos: [
    { id: 'a', type: 'c', date: '2026-11-01', time: '09:00', desc: 'Antes del ajuste', amount: 1000, src: 'manual' },
    { id: 'b', type: 'c', date: '2026-11-24', time: '08:57', desc: 'SB 460 ROGER DE F', amount: 4063, src: 'mail', key: '2026-11-24T08:57|4063|SB 460 ROGER DE F', acct: '4018' },
    { id: 'c', type: 'd', date: '2026-11-15', time: '12:00', desc: 'Sueldo', amount: 100000, src: 'manual' },
    { id: 'e', type: 'c', date: '2026-11-20', time: '18:28', desc: 'Giro en cajero', amount: 20000, src: 'mail', key: '2026-11-20T18:28|20000|GIRO EN CAJERO', acct: '4018' },
    { id: 'f', type: 'c', date: '2026-10-30', time: '12:00', desc: 'Octubre', amount: 5000, src: 'manual' },
  ] }));
  assert.equal(r.app, 'fan');
  // El aviso del 24 nov ya llegó por el sistema nuevo, con el id del lector: no se duplica
  const a = { 'movimientos/2026-11.json': [{ origen: 'aviso', aviso: 1, cuenta: 'fan', fecha: '2026-11-24', hora: '08:57', comercio: 'SB 460 ROGER DE F', monto: 4063, tipo: 'compra', terminacion: '4018', id: 'fan|2026-11-24T08:57|4063|SB460ROGERDEF' },
    { origen: 'aviso', cuenta: 'fan', fecha: '2026-11-24', hora: '10:00', comercio: 'Otra cuenta', monto: 999, tipo: 'compra', terminacion: '1111', id: 'fan|otra' }] };
  aplicarTodos(r, a);
  assert.equal(a['movimientos/2026-11.json'].length, 5);
  assert.equal(a['movimientos/2026-10.json'].length, 1);
  const E = F.estadoCuentas(a['cuentas.json'], movsDe(a), '2026-11-24');
  assert.equal(E.fan.saldo, 500000 + 100000 - 4063 - 20000);
  assert.equal(E.fan.gastoMes, 1000 + 4063 + 20000);
  assert.equal(F.cuenta(a['cuentas.json'], 'fan').terminacion, '4018');
  assert.equal(a['movimientos/2026-11.json'].find((m) => m.fecha === '2026-11-20').tipo, 'giro');
});

test('Master: respaldo de la app antigua (utilizado desde el día de partida y cupo)', () => {
  const r = F.leerRespaldo(JSON.stringify({ app: 'master', v: 2, tarjeta: { limit: 2000000, desde: '2026-10-01', saldo: 300000 }, movimientos: [
    { id: 'x', type: 'c', date: '2026-09-30', amount: 7000, desc: 'Antes', who: 'T', n: 1 },
    { id: 'y', type: 'c', date: '2026-10-10', amount: 120000, desc: 'TV', who: 'A', n: 6, prox: '2026-10', src: 'manual' },
    { id: 'z', type: 'a', date: '2026-11-05', amount: 200000, desc: 'Pago' },
    { id: 'w', type: 'g', date: '2026-11-06', amount: 3500, desc: 'Comisión' },
    { id: 'q', type: 'q', date: '2026-10-01', amount: 40000, n: 4, prox: '2026-11', desc: 'Cuotas anteriores' },
    { id: 'm', type: 'c', date: '2026-11-23', time: '20:15', amount: 15990, desc: 'FARMACIA', who: 'T', n: 1, src: 'mail', key: '2026-11-23T20:15|15990|FARMACIA', card: '9908' },
  ] }));
  const a = aplicarTodos(r, {});
  const E = F.estadoCuentas(a['cuentas.json'], movsDe(a), '2026-11-24');
  assert.equal(E.master.utilizado, 300000 + 120000 - 200000 + 3500 + 40000 + 15990);
  assert.equal(E.master.disponible, 2000000 - E.master.utilizado);
  assert.equal(E.master.inicio, null);                       // sin estado de cuenta, Master pide empezar con uno
  assert.equal(E.master.adicionalMes, 0);
  assert.ok(movsDe(a).some((m) => m.id === 'master|2026-11-23T20:15|15990|FARMACIA' && m.titular === 'Titular'));
  assert.ok(movsDe(a).filter(F.esCuotas).every((m) => !('titular' in m)));
  assert.ok(F.avisos(E, F.estadoPagos({}), '2026-11-24').some((x) => x.texto === 'Empieza Master desde el estado de cuenta del banco'));
});

// Estado de cuenta ficticio con la misma forma que el del banco (A + B + D + E + G)
const estadoFicticio = () => ({ app: 'master-estado', v: 1, cupo: 1000000,
  estado: { desde: '2026-10-23', hasta: '2026-11-20', pagar_hasta: '2026-12-07', facturado: 51166, minimo: 9000, utilizado: 241166,
    anterior: { desde: '2026-09-23', hasta: '2026-10-22', facturado: 300000 },
    pagos: [['2026-10-30', 'MONTO CANCELADO', -350000]],
    titular: [['2026-10-24', 'Panadería', 10000], ['2026-11-04', 'Bencina', 20000]],
    adicional: [['2026-10-29', 'Farmacia', 5000]],
    cuotas: [['2026-08-14', 'Viaje', 200000, 3, 3, 66666]],
    cargos: [['2026-11-16', 'Devolución tienda', -1000], ['2026-11-02', 'Impuesto de timbres', 500]],
    nuevas: [['2026-10-31', 'Tienda', 90000, 3, 30000], ['2026-11-14', 'Colegio', 100000, 3, 33333]] },
  cuotas: [['2026-10-31', 'Tienda', 90000, 3, '2026-12'], ['2026-11-14', 'Colegio', 100000, 3, '2026-12']] });
const empezar = () => {
  const r = F.leerRespaldo(JSON.stringify(estadoFicticio()));
  assert.ok(!r.error, r.error);
  return { r, cs: F.aplicar('cuentas.json', null, r.cambios[0].cambio) };
};
// Movimientos de la facturación de diciembre (21 nov al 20 dic)
const movsDic = [
  { id: 'master|antes', origen: 'aviso', cuenta: 'master', fecha: '2026-11-19', hora: '10:00', comercio: 'Antes del inicio', monto: 999, tipo: 'compra', terminacion: '9908' },
  { id: 'master|t1', origen: 'aviso', cuenta: 'master', fecha: '2026-11-22', hora: '10:00', comercio: 'Supermercado', monto: 20000, tipo: 'compra', terminacion: '9908' },
  { id: 'master|a1', origen: 'aviso', cuenta: 'master', fecha: '2026-11-23', hora: '11:00', comercio: 'Cafetería', monto: 7000, tipo: 'compra', terminacion: '4526' },
  { id: 'master|c1', origen: 'aviso', cuenta: 'master', fecha: '2026-11-25', hora: '12:00', comercio: 'Muebles', monto: 60000, tipo: 'compra', terminacion: '4526', cuotas: 3 },
  { id: 'master-p1', origen: 'manual', cuenta: 'master', fecha: '2026-12-05', hora: '', comercio: 'Pago estado de cuenta', monto: 51166, tipo: 'pago' },
  { id: 'master|d1', origen: 'aviso', cuenta: 'master', fecha: '2026-12-06', hora: '09:00', comercio: 'Reversa Cafetería', monto: 2000, tipo: 'devolucion' },
  { id: 'master-g1', origen: 'manual', cuenta: 'master', fecha: '2026-12-07', hora: '', comercio: 'Impuesto de timbres', monto: 300, tipo: 'cargo' },
  { id: 'fan|x', origen: 'aviso', cuenta: 'fan', fecha: '2026-12-01', hora: '', comercio: 'Otra cuenta', monto: 5000, tipo: 'compra' },
];

test('Master: empezar desde el estado de cuenta, que cuadra como el del banco', () => {
  const { r, cs } = empezar();
  assert.equal(r.app, 'master-estado');
  assert.equal(r.cuadra, true);                               // utilizado = facturado + cuotas por facturar
  const c = F.cuenta(cs, 'master');
  assert.deepEqual([c.cupo, c.inicio, c.deuda_inicial.monto, c.deuda_inicial.fecha, c.facturaciones.length, c.cuotas.length], [1000000, '2026-11-21', 241166, '2026-11-21', 1, 2]);
  const ex = F.extractoMaster(c, [], '2026-11-20', '2026-11-26');
  assert.deepEqual([ex.anterior, ex.pagos.total, ex.titular.total, ex.adicional.total, ex.cuotas.total, ex.cargos.total, ex.total, ex.diferencia],
    [300000, -350000, 30000, 5000, 66666, -500, 51166, 0]);
  assert.deepEqual(ex.cuotas.filas.map((x) => x.cuota + '/' + x.de), ['3/3']);
  assert.deepEqual(ex.cargos.filas.map((x) => x.tipo), ['abono', 'cargo']);   // la devolución es un abono, no un pago
  assert.deepEqual(ex.nuevas.filas.map((x) => [x.comercio, x.cuota, x.de, x.primera]), [['Tienda', 0, 3, '2026-12'], ['Colegio', 0, 3, '2026-12']]);
  // Si el detalle no suma el monto facturado, no se acepta
  const malo = estadoFicticio(); malo.estado.facturado = 51167;
  assert.match(F.leerRespaldo(JSON.stringify(malo)).error, /suma \$\s51\.166/);
});

test('Master: facturación en curso con Titular, Adicional, cuotas, cargos y abonos, y pagos aparte', () => {
  const { cs } = empezar();
  const E = F.estadoCuentas(cs, movsDic, '2026-12-10'), m = E.master;
  assert.equal(m.utilizado, 241166 + 20000 + 7000 + 60000 - 51166 - 2000 + 300);
  assert.equal(m.disponible, 1000000 - m.utilizado);
  assert.deepEqual([m.enCurso.desde, m.enCurso.hasta, m.enCurso.estimado, m.porCerrar], ['2026-11-21', '2026-12-20', true, false]);
  assert.deepEqual([m.porPagar.facturado, m.porPagar.pagado, m.porPagar.falta, m.porPagar.pagar_hasta], [51166, 51166, 0, '2026-12-07']);
  const ex = m.extracto;
  assert.deepEqual(ex.titular.filas.map((x) => x.id), ['master|t1']);           // la compra anterior al inicio no cuenta
  assert.deepEqual(ex.adicional.filas.map((x) => x.id), ['master|a1']);
  assert.deepEqual(ex.cuotas.filas.map((x) => x.comercio + ' ' + x.cuota + '/' + x.de + ' ' + x.monto), ['Tienda 1/3 30000', 'Colegio 1/3 33333']);
  assert.deepEqual(ex.cargos.filas.map((x) => x.tipo + ' ' + x.monto), ['abono -2000', 'cargo 300']);
  assert.deepEqual(ex.pagos.filas.map((x) => x.monto), [-51166]);
  assert.equal(ex.anterior, 51166);
  assert.equal(ex.total, 51166 - 51166 + 20000 + 7000 + 63333 - 1700);
  // La compra en cuotas del 25 nov no es de Titular ni de Adicional: empieza a cobrarse en enero
  assert.deepEqual(ex.nuevas.filas.map((x) => [x.comercio, x.cuota, x.primera, x.valor]), [['Muebles', 0, '2027-01', 20000]]);
  assert.equal(F.tarjetaDe(movsDic[3], F.cuenta(cs, 'master')), '');
  assert.equal(m.cuotasPendiente, 90000 + 100000 + 60000);
  assert.deepEqual(m.cuotas.map((x) => x.q.comercio + ' ' + x.siguiente + '/' + x.q.n + ' ' + x.mesSiguiente), ['Tienda 1/3 2026-12', 'Colegio 1/3 2026-12', 'Muebles 1/3 2027-01']);
  assert.equal(m.titularMes, 0);
  assert.equal(m.gastoMes, 300);                                 // en diciembre solo el cargo; el pago y el abono entran
});

test('Master: cerrar con el estado de cuenta, diferencia con el banco y reabrir', () => {
  let { cs } = empezar();
  const h = '2026-12-22', c0 = F.cuenta(cs, 'master');
  // El banco cerró el 18 dic e incluyó un cargo de $100 que no se anotó
  const ex0 = F.extractoMaster(Object.assign({}, c0, { proximo_cierre: '2026-12-18' }), movsDic, '2026-12-18', h);
  const uti = F.utilizadoAl(c0, movsDic, '2026-12-18');
  cs = F.aplicar('cuentas.json', cs, { id: 'k1', tipo: 'cerrarFacturacion', fact: { mes: '2026-12', desde: '2026-11-21', hasta: '2026-12-18', pagar_hasta: '2027-01-05', facturado: ex0.calculado + 100, utilizado: uti + 100, calculado: ex0.calculado } });
  const c = F.cuenta(cs, 'master');
  assert.deepEqual(c.deuda_inicial, { monto: uti + 100, fecha: '2026-12-19' });
  const dic = F.extractoMaster(c, movsDic, '2026-12-18', h);
  assert.deepEqual([dic.cerrada, dic.total, dic.diferencia], [true, ex0.calculado + 100, 100]);
  const m = F.estadoCuentas(cs, movsDic, h).master;
  assert.deepEqual([m.enCurso.desde, m.enCurso.hasta, m.porPagar.facturado, m.porPagar.falta], ['2026-12-19', '2027-01-18', ex0.calculado + 100, ex0.calculado + 100]);
  assert.deepEqual(m.extracto.cuotas.filas.map((x) => x.comercio + ' ' + x.cuota + '/' + x.de), ['Tienda 2/3', 'Colegio 2/3', 'Muebles 1/3']);
  assert.equal(m.extracto.anterior, ex0.calculado + 100);
  assert.equal(m.cuotasPendiente, 2 * 30000 + (33333 + 33334) + 60000);   // Tienda y Colegio 2 y 3 (la última ajusta), Muebles entera
  assert.ok(F.avisos(F.estadoCuentas(cs, movsDic, '2026-12-30'), F.estadoPagos({}), '2026-12-30').some((x) => /^Pagar Master hasta el 5 ene/.test(x.texto)));
  // Reabrir: vuelve la partida anterior y el cierre queda como próximo cierre
  cs = F.aplicar('cuentas.json', cs, { id: 'k2', tipo: 'reabrirFacturacion', hasta: '2026-12-18' });
  const c2 = F.cuenta(cs, 'master');
  assert.deepEqual([c2.facturaciones.length, c2.deuda_inicial.monto, c2.proximo_cierre], [1, 241166, '2026-12-18']);
  // El estado de cuenta con que se empezó no se puede reabrir
  cs = F.aplicar('cuentas.json', cs, { id: 'k3', tipo: 'reabrirFacturacion', hasta: '2026-11-20' });
  assert.equal(F.cuenta(cs, 'master').facturaciones.length, 1);
  // El respaldo de la app Master antigua no reemplaza el inicio
  cs = F.aplicar('cuentas.json', cs, { id: 'k4', tipo: 'ajustesCuenta', cuenta: 'master', soloSinInicio: true, valores: { deuda_inicial: { monto: 1, fecha: '2026-01-01' }, cupo: 5 } });
  assert.equal(F.cuenta(cs, 'master').cupo, 1000000);
});

test('Master: cuotas como el banco, primera cuota y cierres estimados', () => {
  assert.deepEqual([1, 2, 3].map((k) => F.valorCuota({ monto: 200000, n: 3 }, k)), [66667, 66667, 66666]);
  assert.deepEqual([1, 3].map((k) => F.valorCuota({ monto: 88004, n: 3 }, k)), [29335, 29334]);
  assert.equal(F.valorCuota({ monto: 498460, n: 6, valor: 86326 }, 6), 86326);           // con interés: el valor anotado
  const { cs } = empezar(), c = F.cuenta(cs, 'master');
  // La facturación de una fecha y la primera cuota por omisión (la siguiente)
  assert.deepEqual(['2026-11-20', '2026-11-21', '2026-12-20', '2026-12-21'].map((d) => F.mesDeFacturacion(c, d)), ['2026-11', '2026-12', '2026-12', '2027-01']);
  assert.equal(F.primeraPorDefecto(c, '2026-12-21'), '2027-02');
  // Una compra en cuotas con la primera cuota elegida por el usuario
  const q = F.comprasEnCuotas(c, [{ id: 'x', cuenta: 'master', fecha: '2026-11-22', comercio: 'X', monto: 30000, tipo: 'compra', cuotas: 3, primera: '2026-12' }]).find((y) => y.id === 'x');
  assert.equal(q.primera, '2026-12');
  // La versión anterior guardaba «prox» con la facturación de la compra: se usa la siguiente
  const v = F.comprasEnCuotas(c, [{ id: 'y', cuenta: 'master', fecha: '2026-11-22', comercio: 'Y', monto: 30000, tipo: 'compra', cuotas: 3, prox: '2026-11' }]).find((y) => y.id === 'y');
  assert.equal(v.primera, '2027-01');
  // Cierre estimado el mismo día del último cierre; con un próximo cierre indicado, ese
  const l = F.facturaciones(Object.assign({}, c, { proximo_cierre: '2026-12-22' }), '2027-03-01');
  assert.deepEqual(l.map((p) => p.desde + '…' + p.hasta), ['2026-10-23…2026-11-20', '2026-11-21…2026-12-22', '2026-12-23…2027-01-20', '2027-01-21…2027-02-20', '2027-02-21…2027-03-20']);
  assert.equal(F.mismoDia('2027-01-31', 1, 31), '2027-02-28');
  // Titular o Adicional: lo elegido o la terminación del aviso; nunca en una compra en cuotas
  assert.equal(F.tarjetaDe({ cuenta: 'master', tipo: 'compra', terminacion: '4526' }, c), 'Adicional');
  assert.equal(F.tarjetaDe({ cuenta: 'master', tipo: 'compra', terminacion: '4526', titular: 'Titular' }, c), 'Titular');
  assert.equal(F.tarjetaDe({ cuenta: 'master', tipo: 'compra' }, c), 'Titular');
  assert.equal(F.tarjetaDe({ cuenta: 'master', tipo: 'compra', titular: 'Adicional', cuotas: 3 }, c), '');
  assert.equal(F.tarjetaDe({ cuenta: 'master', tipo: 'pago' }, c), '');
  assert.equal(F.signo({ tipo: 'pago' }), 1);
});

test('LiderBCI: total del periodo, puntos por comercio y cierre del periodo', () => {
  const r = F.leerRespaldo(JSON.stringify({ v: 2, compras: [
    { id: '1', date: '2026-11-02', store: 'Lider Express Ñuñoa', amount: 18450 },
    { id: '2', date: '2026-11-03', store: 'Jumbo Costanera', amount: 30000 },
    { id: '3', date: '2026-11-04', store: 'Farmacia', amount: 9990 },
    { id: '4', date: '2026-11-05', store: 'Lider', amount: 5000, kind: 'devolucion' },
    { id: '5', date: '2026-11-06', store: 'Pago', amount: 10000, kind: 'abono' },
  ], puntos: [{ id: 'c1', type: 'cierre', date: '2026-10-25', pts: 1200 }, { id: 'k1', type: 'canje', date: '2026-10-30', pts: -500 }] }));
  let a = aplicarTodos(r, {});
  let E = F.estadoCuentas(a['cuentas.json'], movsDe(a), '2026-11-24');
  assert.equal(E.liderbci.total, 18450 + 30000 + 9990 - 5000 - 10000);
  assert.equal(E.liderbci.puntosPeriodo, 1107 + 0 + 99 - 300);
  assert.equal(E.liderbci.puntos, 906 + 1200 - 500);
  a['cuentas.json'] = F.aplicar('cuentas.json', a['cuentas.json'], { id: 'cp', tipo: 'cerrarPeriodo', desde: '2026-11-25', pts: E.liderbci.puntosPeriodo, fecha: '2026-11-24', idMov: 'pc' });
  E = F.estadoCuentas(a['cuentas.json'], movsDe(a), '2026-11-25');
  assert.deepEqual([E.liderbci.total, E.liderbci.puntos], [0, 1606]);
});

test('Copec: saldo, devolución de un aviso y twin con el id del lector', () => {
  const r = F.leerRespaldo(JSON.stringify({ app: 'copec', v: 1, cuenta: { amount: 20000, at: '2026-11-20T00:00' }, movimientos: [
    { id: 'u', type: 'c', date: '2026-11-21', time: '06:10', desc: 'Carga bip!', amount: 5000, src: 'mail', key: 'OP845067|5000' },
    { id: 'v', type: 'd', date: '2026-11-22', time: '10:00', desc: 'Anulación · Comercio', amount: 1000, src: 'mail', key: 'AN123|1000' },
    { id: 'w', type: 'd', date: '2026-11-23', time: '12:00', desc: 'Carga desde FAN', amount: 30000, src: 'manual' },
  ] }));
  const a = aplicarTodos(r, {});
  const E = F.estadoCuentas(a['cuentas.json'], movsDe(a), '2026-11-24');
  assert.equal(E.copec.saldo, 20000 - 5000 + 1000 + 30000);
  assert.deepEqual(movsDe(a).map((m) => m.tipo).sort(), ['abono', 'compra', 'devolucion']);
  assert.ok(movsDe(a).some((m) => m.id === 'copec|OP845067|5000|'));
});

test('Pagos del mes: respaldo, marcar y mes nuevo', () => {
  const r = F.leerRespaldo(JSON.stringify({ v: 1, title: 'Noviembre 2026', sections: [
    { id: 'a', name: 'A inicios de mes', items: [{ id: 'p1', text: 'Arriendo', done: true, at: '2026-11-02' }, { id: 'p2', text: 'Luz', done: false }] },
    { id: 'b', name: 'A mitad de mes', items: [{ id: 'p3', text: 'Regalo', done: false, once: true }] },
  ], history: [] }));
  let p = F.aplicar('pagos.json', null, r.cambios[0].cambio);
  assert.deepEqual(F.estadoPagos(p).hechos, 1);
  p = F.aplicar('pagos.json', p, { id: 'h', tipo: 'pagoHecho', seccion: 'sa', idPago: 'pp2', hecho: true, fecha: '2026-11-24' });
  assert.equal(F.estadoPagos(p).hechos, 2);
  p = F.aplicar('pagos.json', p, { id: 'n', tipo: 'mesNuevo', titulo: 'Diciembre 2026', fecha: '2026-12-01' });
  const e = F.estadoPagos(p);
  assert.deepEqual([p.titulo, e.total, e.hechos, p.historial[0].pagos.length], ['Diciembre 2026', 2, 0, 3]);
  const av = F.avisos(F.estadoCuentas(F.PLANTILLAS['cuentas.json'], [], '2026-12-08'), F.estadoPagos(Object.assign({}, p)), '2026-12-08');
  assert.ok(av.some((x) => x.texto === 'Faltan 2 pagos del mes'));
});

test('Movimientos: agregar, editar y borrar por id, en orden del más nuevo al más antiguo', () => {
  let l = [];
  l = F.aplicar('movimientos/2026-11.json', l, { tipo: 'movimiento', mov: { id: 'a', cuenta: 'fan', fecha: '2026-11-01', hora: '10:00', monto: 1, tipo: 'compra' } });
  l = F.aplicar('movimientos/2026-11.json', l, { tipo: 'movimiento', mov: { id: 'b', cuenta: 'fan', fecha: '2026-11-03', hora: '', monto: 2, tipo: 'compra' } });
  l = F.aplicar('movimientos/2026-11.json', l, { tipo: 'movimiento', mov: { id: 'a', cuenta: 'fan', fecha: '2026-11-01', hora: '10:00', monto: 5, tipo: 'compra' } });
  assert.deepEqual(l.map((m) => m.id + m.monto), ['b2', 'a5']);
  l = F.aplicar('movimientos/2026-11.json', l, { tipo: 'borrarMovimiento', idMov: 'b' });
  assert.equal(l.length, 1);
});

test('Mesadas: respaldo, totales por hija y del mes', () => {
  const r = F.leerRespaldo(JSON.stringify([
    { id: 'a1', who: 'piti', amount: 10000, subject: 'Almuerzo', date: '2026-11-03', ts: 1 },
    { id: 'a2', who: 'emi', amount: 15000, subject: 'Ropa', date: '2026-11-10', ts: 2 },
    { id: 'a3', who: 'piti', amount: 5000, subject: 'Almuerzo', date: '2026-10-20', ts: 3 },
  ]));
  assert.equal(r.app, 'mesadas');
  const m = F.aplicar('mesadas.json', null, r.cambios[0].cambio);
  const e = F.estadoMesadas(m, '2026-11-24');
  assert.deepEqual([e.por.Piti.total, e.por.Piti.mes, e.por.Emi.mes, e.mes, e.total], [15000, 10000, 15000, 25000, 30000]);
  assert.equal(e.sugerencias[0], 'Almuerzo');
});

// ---- Cálculo de la app Mis créditos, copiado sin cambios (repo pablocarvallo/mis-creditos), para comparar ----
const MC = (() => {
  const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
  const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
  const RED_CREDITO = 10000;
  function tasaMensual(c){ const t = num(c.tasa) / 100; return c.tasaTipo === 'anual' ? t / 12 : t; }
  function factorVP(i, d){ if (d <= 0) return 0; if (i === 0) return d; const f = Math.pow(1 + i, d); return (f - 1) / (i * f); }
  function exacto(c, i, k){ const d = c.plazo - k; if (d <= 0) return 0; return Math.max(0, c.cuota * factorVP(i, d) + c.ajuste); }
  function redondear(v, mon){ return mon === 'UF' ? Math.round(v * 100) / 100 : RED_CREDITO * Math.round(v / RED_CREDITO); }
  function calc(c){
    const n = c.plazo, i = tasaMensual(c), k = Math.min(n, c.pagadasInicial + c.pagos.length), rem = n - k;
    const vp = c.cuota * factorVP(i, rem);
    const saldo = redondear(exacto(c, i, k), c.moneda), inicial = redondear(exacto(c, i, 0), c.moneda);
    return { k, rem, saldo, inicial, porPagar: c.cuota * rem, pct: inicial > 0 ? limitar((inicial - saldo) / inicial, 0, 1) : k / n };
  }
  const aB64 = t => { const b = new TextEncoder().encode(t); let bin = ''; for (let i = 0; i < b.length; i++) bin += String.fromCharCode(b[i]); return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const huella = t => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); };
  const codigo = (creditos) => { const cuerpo = aB64(JSON.stringify({ v: 1, creditos })); return 'MC1:' + cuerpo + '.' + huella(cuerpo); };
  return { calc, codigo };
})();

test('Mis créditos: el código MC1 se lee y los saldos coinciden con la app Mis créditos', () => {
  const viejos = [
    { nombre: 'Consumo Banco', tipo: 'consumo', moneda: 'CLP', cuota: 187432, plazo: 36, tasa: 1.49, tasaTipo: 'mensual', ajuste: 0, pagadasInicial: 10, pagos: [{ fecha: '2026-10-05' }, { fecha: '2026-11-05' }], montoInicial: 0, pendienteBase: 0, abonos: [], creado: 1700000000000 },
    { nombre: 'Auto', tipo: 'consumo', moneda: 'CLP', cuota: 245000, plazo: 48, tasa: 15.6, tasaTipo: 'anual', ajuste: -3500, pagadasInicial: 40, pagos: [], montoInicial: 0, pendienteBase: 0, abonos: [], creado: 1700000000001 },
    { nombre: 'Hipotecario', tipo: 'hipotecario', moneda: 'UF', cuota: 18.34567, plazo: 240, tasa: 4.1, tasaTipo: 'anual', ajuste: 0, pagadasInicial: 60, pagos: [{ fecha: '2026-11-01' }], montoInicial: 0, pendienteBase: 0, abonos: [], creado: 1700000000002 },
    { nombre: 'Préstamo familiar', tipo: 'abonos', moneda: 'CLP', cuota: 0, plazo: 1, tasa: 0, tasaTipo: 'mensual', ajuste: 0, pagadasInicial: 0, pagos: [], montoInicial: 1000000, pendienteBase: 800000, abonos: [{ fecha: '2026-11-01', monto: 100000 }], creado: 1700000000003 },
  ];
  const r = F.leerRespaldo(MC.codigo(viejos));
  assert.equal(r.app, 'creditos');
  const cr = F.aplicar('creditos.json', null, r.cambios[0].cambio);
  const E = F.estadoCreditos(cr, '2026-11-24');
  viejos.slice(0, 3).forEach((v, i) => {
    const a = MC.calc(v), b = E.lista[i].e;
    assert.deepEqual([b.k, b.rem, b.saldo, b.inicial, b.porPagar, b.pct], [a.k, a.rem, a.saldo, a.inicial, a.porPagar, a.pct], v.nombre);
  });
  assert.deepEqual([E.lista[3].e.saldo, E.lista[3].e.pagado], [700000, 300000]);
  assert.equal(E.total.n, 2);
  assert.equal(E.total.cuotasMes, 187432 + 245000);
  assert.equal(E.total.saldo % 100000, 0);
  assert.match(F.leerRespaldo('MC1:abc.def').error, /incompleto/);
});

test('Mis créditos: pagar una cuota, deshacer y abonar', () => {
  let cr = F.aplicar('creditos.json', null, { id: 'c', tipo: 'credito', credito: { id: 'x', nombre: 'X', tipo: 'consumo', moneda: 'CLP', cuota: 100000, plazo: 3, tasa: 0, tasa_tipo: 'mensual', ajuste: 0, pagadas_inicial: 1, pagos: [], creado: 1 } });
  cr = F.aplicar('creditos.json', cr, { id: 'p1', tipo: 'pagoCuota', idCredito: 'x', fecha: '2026-11-24' });
  cr = F.aplicar('creditos.json', cr, { id: 'p2', tipo: 'pagoCuota', idCredito: 'x', fecha: '2026-12-24' });
  cr = F.aplicar('creditos.json', cr, { id: 'p3', tipo: 'pagoCuota', idCredito: 'x', fecha: '2027-01-24' });   // ya no quedan cuotas
  assert.equal(cr.creditos[0].pagos.length, 2);
  assert.equal(F.estadoCredito(cr.creditos[0], '2026-12-30').rem, 0);
  cr = F.aplicar('creditos.json', cr, { id: 'd', tipo: 'deshacerPago', idCredito: 'x' });
  assert.equal(F.estadoCredito(cr.creditos[0], '2026-12-30').rem, 1);
});

test('Respaldos que no son de Finanzas', () => {
  assert.match(F.leerRespaldo('{"v":1,"cases":[],"items":[]}').error, /Casa/);
  assert.ok(F.leerRespaldo('hola').error);
});

test('BCH: saldo de la cuenta corriente con transferencias, traspasos, pagos y cuotas; disponible = FAN + BCH', () => {
  const cs = cuentas();
  Object.assign(F.cuenta(cs, 'fan'), { terminacion: '4018', saldo_inicial: { monto: 40166, fecha: '2026-12-06T22:50' } });
  Object.assign(F.cuenta(cs, 'bch'), { terminacion: '8508', saldo_inicial: { monto: 71723, fecha: '2026-12-06T22:50' } });
  Object.assign(F.cuenta(cs, 'copec'), { saldo_inicial: { monto: 43820, fecha: '2026-12-06T22:50' } });
  assert.deepEqual(F.ORDEN, ['fan', 'bch', 'copec', 'liderbci', 'master']);
  const m = (o) => Object.assign({ hora: '12:00', origen: 'aviso' }, o);
  const movs = [
    m({ id: 'antes', cuenta: 'bch', tipo: 'transferencia', fecha: '2026-12-06', hora: '20:28', monto: 5000, comercio: 'Antes del saldo' }),
    m({ id: 'tef|1', cuenta: 'bch', tipo: 'transferencia', fecha: '2026-12-07', monto: 16000, comercio: 'Marcelo Carvallo' }),
    m({ id: 'tef|2', cuenta: 'bch', tipo: 'traspaso', fecha: '2026-12-07', monto: 100000, comercio: 'Traspaso a FAN', hacia: 'fan' }),
    m({ id: 'fan|tef|2', cuenta: 'fan', tipo: 'deposito', fecha: '2026-12-07', monto: 100000, comercio: 'Traspaso desde BCH' }),
    m({ id: 'tef|3', cuenta: 'bch', tipo: 'traspaso', fecha: '2026-12-08', monto: 30000, comercio: 'Traspaso a Copec', hacia: 'copec' }),
    m({ id: 'copec|tef|3', cuenta: 'copec', tipo: 'abono', fecha: '2026-12-08', monto: 30000, comercio: 'Traspaso desde BCH' }),
    m({ id: 'tef|4', cuenta: 'bch', tipo: 'traspaso', fecha: '2026-12-08', monto: 14000, comercio: 'Traspaso a Mercado Pago' }),
    m({ id: 'master|pago|x', cuenta: 'master', tipo: 'pago', fecha: '2026-12-09', monto: 200000, terminacion: '9908' }),
    m({ id: 'bch|pago|x', cuenta: 'bch', tipo: 'pago_tarjeta', fecha: '2026-12-09', monto: 200000, tarjeta: '9908', comercio: 'Pago de Master ****9908' }),
    m({ id: 'bch|cuentas|1', cuenta: 'bch', tipo: 'pago_cuenta', fecha: '2026-12-09', monto: 15364, comercio: 'Claro Móvil' }),
    m({ id: 'bch|tefr|1', cuenta: 'bch', tipo: 'recibida', fecha: '2026-12-10', monto: 50000, comercio: 'Ana Soto' }),
    m({ id: 'bch-m1', cuenta: 'bch', tipo: 'ingreso', fecha: '2026-12-10', monto: 2000000, comercio: 'Sueldo', origen: 'manual' }),
    m({ id: 'bch-m2', cuenta: 'bch', tipo: 'gasto', fecha: '2026-12-11', monto: 3000, comercio: 'Comisión', origen: 'manual' }),
    m({ id: 'bch|credito|sco|p0', cuenta: 'bch', tipo: 'credito', fecha: '2026-12-11', hora: '', monto: 99420, comercio: 'SCO 1 · cuota 65', origen: 'manual' }),
    m({ id: 'bch|compra', cuenta: 'bch', tipo: 'compra', fecha: '2026-12-11', monto: 9990, terminacion: '8508', comercio: 'FARMACIA' }),
    m({ id: 'bch|otra', cuenta: 'bch', tipo: 'compra', fecha: '2026-12-11', monto: 777, terminacion: '1111', comercio: 'Otra cuenta' }),
    m({ id: 'fan|1', cuenta: 'fan', tipo: 'compra', fecha: '2026-12-11', monto: 6000, terminacion: '4018' }),
    m({ id: 'copec|1', cuenta: 'copec', tipo: 'compra', fecha: '2026-12-11', monto: 1500 }),
  ];
  const E = F.estadoCuentas(cs, movs, '2026-12-12');
  assert.equal(E.bch.saldo, 71723 - 16000 - 100000 - 30000 - 14000 - 200000 - 15364 + 50000 + 2000000 - 3000 - 99420 - 9990);
  assert.equal(E.fan.saldo, 40166 + 100000 - 6000);
  assert.equal(E.copec.saldo, 43820 + 30000 - 1500);
  assert.equal(E.bch.propios.some((x) => x.id === 'bch|otra'), false);   // otra terminación: no es de BCH
  // Disponible = FAN + BCH (Copec va aparte)
  assert.deepEqual(F.disponible(E), { fan: E.fan.saldo, bch: E.bch.saldo, total: E.fan.saldo + E.bch.saldo, definida: true });
  // Sin movimientos, el disponible es la suma de los saldos de partida
  assert.equal(F.disponible(F.estadoCuentas(cs, [], '2026-12-06')).total, 40166 + 71723);
  // Sin saldo de BCH, suma solo FAN; sin ninguno, no está definido
  const sinBch = cuentas();
  F.cuenta(sinBch, 'fan').saldo_inicial = { monto: 1000, fecha: '2026-12-01T00:00' };
  assert.deepEqual(F.disponible(F.estadoCuentas(sinBch, [], '2026-12-06')), { fan: 1000, bch: null, total: 1000, definida: true });
  assert.equal(F.disponible(F.estadoCuentas(cuentas(), [], '2026-12-06')).definida, false);
  // Signos de los tipos nuevos
  assert.deepEqual(['traspaso', 'pago_tarjeta', 'pago_cuenta', 'credito', 'transferencia', 'gasto'].map((tipo) => F.signo({ tipo })), [-1, -1, -1, -1, -1, -1]);
  assert.deepEqual(['recibida', 'ingreso', 'deposito', 'abono'].map((tipo) => F.signo({ tipo })), [1, 1, 1, 1]);
  assert.deepEqual(F.TIPOS_DE.bch, ['gasto', 'ingreso', 'transferencia']);
  assert.equal(F.TIPOS_DE.flujo, undefined);
  // Saldo de BCH bajo cero: aviso; sin saldo de partida: falta el punto de partida
  const neg = F.avisos(F.estadoCuentas(cs, [m({ id: 'g', cuenta: 'bch', tipo: 'gasto', fecha: '2026-12-07', monto: 90000 })], '2026-12-07'), { pendientes: [] }, '2026-12-07');
  assert.ok(neg.some((x) => x.ir === 'bch' && x.tono === 'neg'));
  assert.ok(F.avisos(F.estadoCuentas(cuentas(), [], '2026-12-07'), { pendientes: [] }, '2026-12-07').some((x) => x.ir === 'bch' && /punto de partida de BCH/.test(x.texto)));
});

test('Los movimientos de la cuenta «flujo» de las versiones anteriores son de BCH', () => {
  const cs = cuentas();
  F.cuenta(cs, 'bch').saldo_inicial = { monto: 100000, fecha: '2026-11-01T00:00' };
  const movs = [
    { id: 'i', cuenta: 'flujo', tipo: 'ingreso', fecha: '2026-11-02', hora: '10:00', monto: 500000, origen: 'manual' },
    { id: 't', cuenta: 'flujo', tipo: 'transferencia', fecha: '2026-11-02', hora: '11:00', monto: 30000, origen: 'aviso' },
    { id: 'g', cuenta: 'flujo', tipo: 'gasto', fecha: '2026-11-02', hora: '12:00', monto: 4000, origen: 'manual' },
    { id: 'u', cuenta: 'flujo', tipo: 'gasto', fecha: '2026-11-03', hora: '12:00', monto: 52937, tarjeta: '9908', origen: 'aviso' },
  ];
  const n = F.normalizar(movs);
  assert.deepEqual(n.map((x) => [x.id, x.cuenta, x.tipo]), [['i', 'bch', 'ingreso'], ['t', 'bch', 'transferencia'], ['g', 'bch', 'gasto'], ['u', 'bch', 'pago_tarjeta']]);
  assert.equal(movs[0].cuenta, 'flujo');                       // no cambia la lista original
  assert.equal(F.estadoCuentas(cs, movs, '2026-11-28').bch.saldo, 100000 + 500000 - 30000 - 4000 - 52937);
  // Siguen siendo transferencias para Mesadas
  assert.ok(F.esTransferencia(movs[1]) && F.esTransferencia(n[1]));
  assert.ok(!F.esTransferencia({ cuenta: 'bch', tipo: 'traspaso' }));
});

test('Créditos pagados desde BCH: el pago de cuota sale de BCH; los pagados por transferencia, no', () => {
  const cr = { creditos: [
    { id: 'sco', nombre: 'SCO 1', tipo: 'consumo', moneda: 'CLP', cuota: 99420, plazo: 66, tasa: 6.5, tasa_tipo: 'anual', pagadas_inicial: 62, suma_gasto: true, pagos: [{ fecha: '2026-10-30' }] },
    { id: 'hip', nombre: 'Hipotecario', tipo: 'hipotecario', moneda: 'UF', cuota: 12.66424, plazo: 300, tasa: 2.56, tasa_tipo: 'anual', pagadas_inicial: 135, paga_bch: true, pagos: [] },
    { id: 'flor', nombre: 'Flor batería', tipo: 'consumo', moneda: 'CLP', cuota: 50000, plazo: 6, tasa: 0, tasa_tipo: 'mensual', paga_bch: false, suma_gasto: true, pagos: [] },
    { id: 'polla', nombre: 'Polla', tipo: 'abonos', moneda: 'CLP', monto_inicial: 16000000, pendiente_base: 3400000, pagos: [], abonos: [] },
    { id: 'nuevo', nombre: 'Nuevo', tipo: 'consumo', moneda: 'CLP', cuota: 10000, plazo: 3, tasa: 0, tasa_tipo: 'mensual', pagos: [] },
  ] };
  // paga_bch manda; si falta, suma_gasto (versiones anteriores); si falta, sí salvo las deudas con abonos
  assert.deepEqual(cr.creditos.map(F.pagaDesdeBch), [true, true, false, false, true]);
  const c = cr.creditos[0];
  const mv = F.movimientoCredito(c, 'p', 1, { fecha: '2026-12-01', hora: '09:15', monto: 99420, num: 64 });
  assert.deepEqual(mv, { id: 'bch|credito|sco|p1', origen: 'manual', cuenta: 'bch', tipo: 'credito', fecha: '2026-12-01', hora: '09:15', comercio: 'SCO 1 · cuota 64', monto: 99420, credito: 'sco' });
  assert.equal(F.idMovCredito('sco', 'p', 1), mv.id);
  assert.equal(F.movimientoCredito(c, 'a', 0, { fecha: '2026-12-01', monto: 5000 }).comercio, 'SCO 1 · abono');
  assert.equal(F.signo(mv), -1);
  // El pago de Master anotado a mano sale de BCH con un movimiento que lo acompaña
  const pago = { id: 'master-m1', cuenta: 'master', tipo: 'pago', fecha: '2026-12-07', hora: '10:00', monto: 1690424, origen: 'manual' };
  assert.deepEqual(F.salidaPagoMaster(pago), { id: 'bch|master-m1', origen: 'manual', cuenta: 'bch', tipo: 'pago_tarjeta', fecha: '2026-12-07', hora: '10:00', comercio: 'Pago de Master', monto: 1690424, tarjeta: 'master', de: 'master-m1' });
  assert.ok(F.esPagoTarjeta(pago) && F.esPagoTarjeta(F.salidaPagoMaster(pago)));
});

test('Mesadas por transferencia: asignar, recordar al destinatario, no repetir y no descontar dos veces de BCH', () => {
  const tef = (id, nombre, monto, fecha, mensaje) => ({ id, origen: 'aviso', cuenta: 'bch', tipo: 'transferencia', comercio: nombre, monto, fecha, hora: '09:00', ...(mensaje ? { mensaje } : {}) });
  const t1 = tef('tef|A1', 'Ana Soto', 20000, '2026-11-02', 'mes'), t2 = tef('tef|A2', 'ANA SOTO', 5000, '2026-11-10');
  const t3 = tef('tef|B1', 'Gasfíter Pérez', 45000, '2026-11-05'), t4 = tef('tef|C1', 'Emilia Soto', 15000, '2026-11-06');
  const movs = [t1, t2, t3, t4];
  let md = { personas: ['Piti', 'Emi'], aportes: [{ id: 'a1', hija: 'Emi', monto: 3500, asunto: 'Almuerzo', fecha: '2026-11-09', registrado: 1 }] };
  // Solo se pregunta por Emilia; Ana y el gasfíter no son mesada sin preguntar
  assert.deepEqual(F.transferenciasPorAsignar(md, movs).map((m) => m.id), ['tef|C1']);
  assert.equal(F.mesadasPendientes(md, movs).length, 0);
  // Ana se asigna a mano a Piti y se recuerda: la segunda (con el nombre en mayúsculas) queda pendiente
  md = F.aplicar('mesadas.json', md, { id: 'k1', tipo: 'mesadaTransferencia', mov: t1, hija: 'Piti', recordar: true, registrado: 10 });
  assert.deepEqual(F.aporteDeMovimiento(md, 'tef|A1'), { id: 'a-tef|A1', hija: 'Piti', monto: 20000, asunto: 'Mes', fecha: '2026-11-02', registrado: 10, origen: 'transferencia', mov: 'tef|A1', destinatario: 'Ana Soto' });
  assert.equal(F.hijaDeDestinatario(md, 'Ána  Soto'), 'Piti');
  assert.deepEqual(F.mesadasPendientes(md, movs).map((x) => [x.mov.id, x.hija]), [['tef|A2', 'Piti']]);
  md = F.aplicar('mesadas.json', md, { tipo: 'mesadaTransferencia', mov: t2, hija: 'Piti', registrado: 11 });
  assert.equal(F.mesadasPendientes(md, movs).length, 0);
  // El gasfíter no es mesada; la de Emilia es de Emi solo esta vez
  md = F.aplicar('mesadas.json', md, { tipo: 'mesadaTransferencia', mov: t3, hija: '', recordar: true });
  md = F.aplicar('mesadas.json', md, { tipo: 'mesadaTransferencia', mov: t4, hija: 'Emi' });
  assert.equal(F.hijaDeDestinatario(md, 'Gasfíter Pérez'), '');
  assert.equal(F.hijaDeDestinatario(md, 'Emilia Soto'), null);
  assert.equal(F.transferenciasPorAsignar(md, movs).length, 0);
  const M = F.estadoMesadas(md, '2026-11-28');
  assert.deepEqual([M.por.Piti.mes, M.por.Emi.mes], [25000, 18500]);
  // Cambiar de hija conserva el asunto corregido; eliminar el aporte deja la transferencia como «no es mesada»
  md = F.aplicar('mesadas.json', md, { tipo: 'aporte', aporte: Object.assign({}, F.aporteDeMovimiento(md, 'tef|A1'), { asunto: 'Mesada' }) });
  md = F.aplicar('mesadas.json', md, { tipo: 'mesadaTransferencia', mov: t1, hija: 'Emi' });
  assert.deepEqual([F.aporteDeMovimiento(md, 'tef|A1').hija, F.aporteDeMovimiento(md, 'tef|A1').asunto], ['Emi', 'Mesada']);
  md = F.aplicar('mesadas.json', md, { tipo: 'borrarAporte', idAporte: 'a-tef|A2' });
  assert.deepEqual(md.no_mesada, ['tef|A2']);
  assert.equal(F.mesadasPendientes(md, movs).length, 0);
  assert.equal(F.transferenciasPorAsignar(md, movs).length, 0);
  // Las mesadas no cambian el saldo de BCH: las transferencias salen una vez
  const cs = cuentas();
  F.cuenta(cs, 'bch').saldo_inicial = { monto: 100000, fecha: '2026-11-01T00:00' };
  assert.equal(F.estadoCuentas(cs, movs, '2026-11-28').bch.saldo, 100000 - 85000);
});

test('Mesadas por transferencia: a Josefina o Emilia se pregunta por cada una; a los demás, nunca', () => {
  const tef = (id, nombre, fecha) => ({ id, origen: 'aviso', cuenta: 'flujo', tipo: 'transferencia', comercio: nombre, monto: 10000, fecha, hora: '09:00' });
  const movs = [tef('tef|1', 'Marcelo Carvallo Ceroni', '2026-12-06'), tef('tef|2', 'Lorena Saez', '2026-12-05'), tef('tef|3', 'María Josefina Carvallo Sáez', '2026-12-04'),
    tef('tef|4', 'Emilia Carvallo', '2026-12-03'), tef('tef|5', 'Fintual', '2026-12-02'), tef('tef|6', 'Josefina Carvallo', '2026-12-01')];
  let md = { personas: ['Piti', 'Emi'], aportes: [] };
  assert.deepEqual(['Marcelo Carvallo Ceroni', 'Lorena Saez', 'Fintual', 'Emiliano Rojas', 'Josefa Díaz'].map((n) => F.hijaDeDestinatario(md, n)), ['', '', '', '', '']);
  assert.deepEqual(['Josefina Carvallo', 'MARIA JOSEFINA CARVALLO', 'Emilia Carvallo', 'emilia'].map((n) => F.hijaDeDestinatario(md, n)), [null, null, null, null]);
  assert.deepEqual(F.transferenciasPorAsignar(md, movs).map((m) => m.id), ['tef|3', 'tef|4', 'tef|6']);
  // Lo recordado antes para Josefina o Emilia ya no manda (se pregunta igual); para los demás, sí
  md.destinatarios = { JOSEFINACARVALLO: { nombre: 'Josefina Carvallo', hija: 'Piti' }, EMILIACARVALLO: { nombre: 'Emilia Carvallo', hija: '' }, LORENASAEZ: { nombre: 'Lorena Saez', hija: 'Emi' } };
  assert.deepEqual(F.mesadasPendientes(md, movs).map((x) => [x.mov.id, x.hija]), [['tef|2', 'Emi']]);
  assert.deepEqual(F.transferenciasPorAsignar(md, movs).map((m) => m.id), ['tef|3', 'tef|4', 'tef|6']);
  // Cada una se decide sola: esta de Josefina es mesada de Piti, esta de Emilia no
  md = F.aplicar('mesadas.json', md, { tipo: 'mesadaTransferencia', mov: movs[5], hija: 'Piti', registrado: 1 });
  md = F.aplicar('mesadas.json', md, { tipo: 'mesadaTransferencia', mov: movs[3], hija: '' });
  assert.deepEqual(md.no_mesada, ['tef|4']);
  assert.deepEqual(F.transferenciasPorAsignar(md, movs).map((m) => m.id), ['tef|3']);
  assert.deepEqual(md.destinatarios.JOSEFINACARVALLO, { nombre: 'Josefina Carvallo', hija: 'Piti' });
});

test('Borrar meses anteriores: se borran los movimientos que ya no cambian nada y los saldos de hoy siguen iguales', () => {
  // Master empezó con el estado de cuenta de noviembre y cerró diciembre el 18 dic; hoy es 10 ene 2027
  let { cs } = empezar();
  const hoy = '2027-01-10', c0 = F.cuenta(cs, 'master');
  const ex0 = F.extractoMaster(Object.assign({}, c0, { proximo_cierre: '2026-12-18' }), movsDic, '2026-12-18', hoy);
  cs = F.aplicar('cuentas.json', cs, { id: 'k1', tipo: 'cerrarFacturacion', fact: { mes: '2026-12', desde: '2026-11-21', hasta: '2026-12-18', pagar_hasta: '2027-01-05',
    facturado: ex0.calculado, utilizado: F.utilizadoAl(c0, movsDic, '2026-12-18'), calculado: ex0.calculado } });
  cs = F.aplicar('cuentas.json', cs, { id: 'k2', tipo: 'ajustesCuenta', cuenta: 'fan', valores: { saldo_inicial: { monto: 500000, fecha: '2026-11-01T10:00' } } });
  cs = F.aplicar('cuentas.json', cs, { id: 'k3', tipo: 'ajustesCuenta', cuenta: 'liderbci', valores: { periodo_desde: '2026-12-15' } });
  const mv = (id, cuenta, fecha, tipo, monto, extra) => Object.assign({ id, origen: 'manual', cuenta, fecha, hora: '', comercio: id, monto, tipo }, extra || {});
  const movs = movsDic.filter((m) => m.cuenta === 'master').concat([
    mv('master|dic20', 'master', '2026-12-20', 'compra', 4000, { terminacion: '9908' }),      // después del cierre: cuenta en el utilizado
    mv('fan-oct', 'fan', '2026-10-30', 'compra', 5000), mv('fan-nov', 'fan', '2026-11-15', 'compra', 10000),
    mv('fan-dic', 'fan', '2026-12-03', 'deposito', 50000), mv('fan-ene', 'fan', '2027-01-05', 'compra', 2000),
    mv('copec-dic', 'copec', '2026-12-10', 'compra', 3000),
    mv('lider-dic1', 'liderbci', '2026-12-01', 'compra', 7000), mv('lider-dic20', 'liderbci', '2026-12-20', 'compra', 8000),
    mv('ingreso-dic', 'flujo', '2026-12-01', 'ingreso', 900000), mv('tef|dic', 'bch', '2026-12-02', 'transferencia', 20000), mv('gasto-ene', 'bch', '2027-01-03', 'gasto', 1500),
  ]);
  const antes = F.estadoCuentas(cs, movs, hoy);
  const p = F.planBorrarMeses(cs, movs, '2027-01', hoy);
  assert.equal(p.corte, '2027-01-01');
  assert.deepEqual(p.porCuenta, { master: 6, fan: 3, copec: 1, liderbci: 1, bch: 2 });   // el ingreso de «flujo» es de BCH
  assert.equal(p.n, 13);
  // Se quedan: la compra en cuotas que se sigue cobrando, la que cuenta en el utilizado y la del periodo de LiderBCI
  assert.deepEqual(p.quedan, { 'master-cuotas': 1, 'master-utilizado': 1, 'liderbci-periodo': 1 });
  assert.deepEqual(Object.keys(p.ids).sort(), ['movimientos/2026-10.json', 'movimientos/2026-11.json', 'movimientos/2026-12.json']);
  assert.ok(p.ids['movimientos/2026-11.json'].includes('master|antes') && !p.ids['movimientos/2026-11.json'].includes('master|c1'));
  // FAN: el saldo de partida pasa al 1 de enero con el saldo de ese momento; Copec no tenía saldo de partida
  assert.deepEqual(p.saldos, { fan: { monto: 500000 - 10000 + 50000, fecha: '2027-01-01T00:00' } });
  assert.deepEqual(p.facturaciones, ['2026-12-18']);              // la del inicio ya venía sin movimientos
  // Aplicar el plan: cuentas.json y cada mes
  const a = { 'cuentas.json': cs };
  movs.forEach((m) => { const k = F.archivoMes(F.mesDe(m)); (a[k] = a[k] || []).push(m); });
  a['cuentas.json'] = F.aplicar('cuentas.json', a['cuentas.json'], { id: 'b1', tipo: 'borrarMeses', saldos: p.saldos, previos: p.previos, facturaciones: p.facturaciones, fecha: hoy });
  Object.keys(p.ids).forEach((k) => { a[k] = F.aplicar(k, a[k], { tipo: 'borrarMovimientos', ids: p.ids[k] }); });
  const quedan = movsDe(a);
  assert.deepEqual(quedan.filter((m) => m.fecha < '2027-01-01').map((m) => m.id).sort(), ['lider-dic20', 'master|c1', 'master|dic20']);
  const despues = F.estadoCuentas(a['cuentas.json'], quedan, hoy);
  assert.equal(despues.fan.saldo, antes.fan.saldo);
  assert.equal(despues.fan.saldo, 538000);
  assert.deepEqual([despues.master.utilizado, despues.master.disponible, despues.master.porPagar.falta, despues.master.cuotasPendiente],
    [antes.master.utilizado, antes.master.disponible, antes.master.porPagar.falta, antes.master.cuotasPendiente]);
  assert.deepEqual([despues.master.extracto.total, despues.master.extracto.anterior], [antes.master.extracto.total, antes.master.extracto.anterior]);
  assert.deepEqual([despues.liderbci.total, despues.liderbci.puntosPeriodo], [antes.liderbci.total, antes.liderbci.puntosPeriodo]);
  // El estado de cuenta de diciembre queda con el monto facturado del banco, sin detalle ni diferencia, y no se reabre
  const dic = F.extractoMaster(F.cuenta(a['cuentas.json'], 'master'), quedan, '2026-12-18', hoy);
  assert.deepEqual([dic.cerrada, dic.borrado, dic.conDetalle, dic.total, dic.diferencia, dic.anterior], [true, true, false, ex0.calculado, 0, 51166]);
  const re = F.aplicar('cuentas.json', a['cuentas.json'], { id: 'b2', tipo: 'reabrirFacturacion', hasta: '2026-12-18' });
  assert.equal(F.cuenta(re, 'master').facturaciones.length, 2);
  // Repetir el plan ya no borra nada más
  assert.equal(F.planBorrarMeses(a['cuentas.json'], quedan, '2027-01', hoy).n, 0);
  // Si otro iPhone cambió el saldo de partida entretanto, no se pisa
  const otro = F.aplicar('cuentas.json', cs, { id: 'k9', tipo: 'ajustesCuenta', cuenta: 'fan', valores: { saldo_inicial: { monto: 1, fecha: '2026-12-31T12:00' } } });
  const o = F.aplicar('cuentas.json', otro, { id: 'b3', tipo: 'borrarMeses', saldos: p.saldos, previos: p.previos, facturaciones: [], fecha: hoy });
  assert.deepEqual(F.cuenta(o, 'fan').saldo_inicial, { monto: 1, fecha: '2026-12-31T12:00' });
  // LiderBCI sin periodo abierto: todo cuenta en el total, no se borra nada
  const sinPeriodo = F.aplicar('cuentas.json', cs, { id: 'k8', tipo: 'ajustesCuenta', cuenta: 'liderbci', valores: { periodo_desde: null } });
  assert.equal(F.planBorrarMeses(sinPeriodo, movs, '2027-01', hoy).quedan['liderbci-periodo'], 2);
});

test('Borrar hasta una fecha: FAN, BCH y Copec mantienen el saldo de hoy; Mesadas borra solo lo suyo', () => {
  const hoy = '2026-11-30';
  let cs = cuentas();
  cs = F.aplicar('cuentas.json', cs, { id: 'k1', tipo: 'ajustesCuenta', cuenta: 'fan', valores: { saldo_inicial: { monto: 300000, fecha: '2026-10-15T09:00' }, terminacion: '1234' } });
  cs = F.aplicar('cuentas.json', cs, { id: 'k2', tipo: 'ajustesCuenta', cuenta: 'copec', valores: { saldo_inicial: { monto: 40000, fecha: '2026-11-20T00:00' } } });
  cs = F.aplicar('cuentas.json', cs, { id: 'k3', tipo: 'ajustesCuenta', cuenta: 'bch', valores: { saldo_inicial: { monto: 70000, fecha: '2026-11-04T12:00' } } });
  const mv = (id, cuenta, fecha, tipo, monto, extra) => Object.assign({ id, origen: 'manual', cuenta, fecha, hora: '12:00', comercio: id, monto, tipo }, extra || {});
  const movs = [
    mv('fan-sep', 'fan', '2026-09-30', 'compra', 1000),                              // antes del saldo: no cuenta
    mv('fan-oct', 'fan', '2026-10-20', 'compra', 10000), mv('fan-dep', 'fan', '2026-11-03', 'deposito', 50000),
    mv('fan-otra', 'fan', '2026-11-04', 'compra', 7000, { terminacion: '9999' }),     // otra cuenta: no cuenta, pero es de FAN
    mv('fan-nov10', 'fan', '2026-11-10', 'giro', 20000), mv('fan-nov11', 'fan', '2026-11-11', 'compra', 3000),
    mv('copec-nov', 'copec', '2026-11-18', 'compra', 2000), mv('copec-nov25', 'copec', '2026-11-25', 'compra', 1500),
    mv('ingreso', 'flujo', '2026-11-01', 'ingreso', 900000), mv('gasto', 'flujo', '2026-11-02', 'gasto', 4000),     // de la versión anterior: son de BCH
    mv('usd', 'bch', '2026-11-05', 'pago_tarjeta', 60000, { tarjeta: '9908' }), mv('tef|P1', 'bch', '2026-11-06', 'transferencia', 25000),
    mv('tef|P2', 'bch', '2026-11-20', 'transferencia', 15000),
    mv('master-pago', 'master', '2026-11-07', 'pago', 100000), mv('lider', 'liderbci', '2026-11-08', 'compra', 9000),
  ];
  const antes = F.estadoCuentas(cs, movs, hoy);
  assert.equal(antes.fan.saldo, 300000 - 10000 + 50000 - 20000 - 3000);
  assert.equal(F.maxBorrarHasta('fan', hoy), '2026-11-29');
  assert.equal(F.maxBorrarHasta('bch', hoy), '2026-11-29');
  assert.equal(F.maxBorrarHasta('mesadas', hoy), hoy);
  // FAN hasta el 10 nov: todos los de FAN de ese día y de antes, también los de otra terminación y los anteriores al saldo
  const p = F.planBorrarHasta(cs, movs, null, 'fan', '2026-11-10', hoy);
  assert.equal(p.corte, '2026-11-11');
  assert.deepEqual(p.ids, { 'movimientos/2026-09.json': ['fan-sep'], 'movimientos/2026-10.json': ['fan-oct'], 'movimientos/2026-11.json': ['fan-dep', 'fan-otra', 'fan-nov10'] });
  assert.deepEqual([p.n, p.salidas, p.entradas, p.primera, p.ultima], [5, 38000, 50000, '2026-09-30', '2026-11-10']);
  assert.deepEqual(p.saldo, { monto: 300000 - 10000 + 50000 - 20000, fecha: '2026-11-11T00:00' });
  assert.deepEqual(p.previo, { monto: 300000, fecha: '2026-10-15T09:00' });
  // Aplicar: el saldo de hoy es el mismo y el resto de las cuentas no cambia
  const a = { 'cuentas.json': F.aplicar('cuentas.json', cs, { id: 'b1', tipo: 'borrarMeses', saldos: { fan: p.saldo }, previos: { fan: p.previo }, facturaciones: [], fecha: hoy }) };
  movs.forEach((m) => { const k = F.archivoMes(F.mesDe(m)); (a[k] = a[k] || []).push(m); });
  Object.keys(p.ids).forEach((k) => { a[k] = F.aplicar(k, a[k], { tipo: 'borrarMovimientos', ids: p.ids[k] }); });
  const quedan = movsDe(a), despues = F.estadoCuentas(a['cuentas.json'], quedan, hoy);
  assert.equal(despues.fan.saldo, antes.fan.saldo);
  assert.deepEqual(quedan.filter((m) => m.cuenta === 'fan').map((m) => m.id), ['fan-nov11']);
  assert.equal(despues.copec.saldo, antes.copec.saldo);
  assert.equal(F.planBorrarHasta(a['cuentas.json'], quedan, null, 'fan', '2026-11-10', hoy).n, 0);
  // Copec hasta el 19 nov: su saldo es del 20 nov, así que el borrado no lo cambia; hoy y mañana no se pueden elegir
  const c = F.planBorrarHasta(cs, movs, null, 'copec', '2026-11-19', hoy);
  assert.deepEqual([c.n, c.saldo, Object.keys(c.ids)], [1, null, ['movimientos/2026-11.json']]);
  assert.equal(F.planBorrarHasta(cs, movs, null, 'copec', hoy, hoy).n, 0);
  // BCH hasta el 10 nov: el ingreso y el gasto de la versión anterior, el pago en dólares y la transferencia; Master y
  // LiderBCI se quedan. El saldo de partida (4 nov, 12:00) pasa al 11 nov con lo que tenía BCH: el de hoy no cambia.
  const g = F.planBorrarHasta(cs, movs, null, 'bch', '2026-11-10', hoy);
  assert.deepEqual(g.ids, { 'movimientos/2026-11.json': ['ingreso', 'gasto', 'usd', 'tef|P1'] });
  assert.deepEqual([g.n, g.salidas, g.entradas, g.partes], [4, 89000, 900000, { ingreso: 1, gasto: 1, pago_tarjeta: 1, transferencia: 1 }]);
  assert.deepEqual(g.saldo, { monto: 70000 - 60000 - 25000, fecha: '2026-11-11T00:00' });
  assert.equal(F.planBorrarHasta(cs, movs, null, 'bch', hoy, hoy).n, 0);   // hoy no se puede elegir
  assert.equal(F.planBorrarHasta(cs, movs, null, 'gastos', '2026-11-10', hoy).n, 0);   // ya no hay «Gastos»
  // Mesadas hasta el 10 nov: los aportes de esos días; la transferencia de la que vino uno queda como «no es mesada»
  let md = { personas: ['Piti', 'Emi'], aportes: [
    { id: 'a1', hija: 'Emi', monto: 3500, asunto: 'Almuerzo', fecha: '2026-11-02', registrado: 1 },
    { id: 'a-tef|P1', hija: 'Piti', monto: 25000, asunto: 'Mes', fecha: '2026-11-06', registrado: 2, origen: 'transferencia', mov: 'tef|P1', destinatario: 'Ana' },
    { id: 'a-tef|P2', hija: 'Piti', monto: 15000, asunto: 'Mes', fecha: '2026-11-20', registrado: 3, origen: 'transferencia', mov: 'tef|P2', destinatario: 'Ana' },
  ], destinatarios: { ANA: { nombre: 'Ana', hija: 'Piti' } } };
  const m = F.planBorrarHasta(cs, movs, md, 'mesadas', '2026-11-10', hoy);
  assert.deepEqual([m.aportes, m.noMesada, m.n, m.salidas, m.partes], [['a1', 'a-tef|P1'], ['tef|P1'], 2, 28500, { Emi: 1, Piti: 1 }]);
  md = F.aplicar('mesadas.json', md, { id: 'b2', tipo: 'borrarAportes', ids: m.aportes, noMesada: m.noMesada });
  assert.deepEqual(md.aportes.map((x) => x.id), ['a-tef|P2']);
  assert.deepEqual(md.no_mesada, ['tef|P1']);
  assert.equal(F.mesadasPendientes(md, movs).length, 0);                    // la transferencia no vuelve a anotarse
  assert.equal(F.estadoMesadas(md, hoy).por.Piti.total, 15000);
  // Fechas no válidas o fuera de las opciones: no se borra nada
  assert.equal(F.planBorrarHasta(cs, movs, md, 'liderbci', '2026-11-10', hoy).n, 0);
  assert.equal(F.planBorrarHasta(cs, movs, md, 'mesadas', '2026-11-31', hoy).n, 0);
});

test('Pegar un aviso: fuente, fechas, montos y movimientos que aparecen', () => {
  const fan = 'Te informamos que se ha realizado una compra por $15.990 con cargo a Cuenta ****4018 en FARMACIA AHUMADA el 23/11/2026 20:15. Revisa Saldos y Movimientos en App Mi Banco o Banco en Línea.';
  const master = 'Te informamos que se ha realizado una compra por $4.063 con Tarjeta de Crédito ****9908 en COPEC PAY el 01/12/2026 07:40.';
  const copec = 'Tu compra en Carga bip! se realizó con éxito\nMonto\n$5.000\nCuenta origen\nCuenta Vista ****1234, Copec Pay\nN° transacción\n845067\nFecha y hora\n2026-11-21 06:10:11';
  // La fuente sale del texto (una compra en Copec con la tarjeta sigue siendo del banco); si no se reconoce, de la cuenta
  assert.equal(F.fuenteAviso(fan, 'copec'), 'bancochile');
  assert.equal(F.fuenteAviso(master, 'copec'), 'bancochile');
  assert.equal(F.fuenteAviso(copec, 'fan'), 'copec');
  assert.equal(F.fuenteAviso('Compra por $1.000 el 02/11/2026', 'copec'), 'copec');
  assert.equal(F.fuenteAviso('Compra por $1.000 el 02/11/2026', 'master'), 'bancochile');
  // Fechas y montos
  assert.deepEqual(F.datosAviso(fan, '2026-12-01'), { fechas: ['2026-11-23'], montos: [15990], meses: ['2026-11'] });
  assert.deepEqual(F.datosAviso(copec, '2026-12-01'), { fechas: ['2026-11-21'], montos: [5000], meses: ['2026-11'] });
  assert.deepEqual(F.datosAviso('Pago por $ 250.000,50 el 30 de noviembre de 2026 y $1.200 el 2/12/2026', '2026-12-02'),
    { fechas: ['2026-11-30', '2026-12-02'], montos: [250000, 1200], meses: ['2026-11', '2026-12'] });
  // Fechas imposibles o futuras no cuentan; sin fecha o sin monto no es un aviso
  assert.deepEqual(F.datosAviso('Compra por $100 el 31/11/2026 y el 15/12/2026', '2026-12-01').fechas, []);
  assert.equal(F.pareceAviso(F.datosAviso('Hola, ¿cómo estás?', '2026-12-01')), false);
  assert.equal(F.pareceAviso(F.datosAviso('Compra el 23/11/2026', '2026-12-01')), false);
  assert.equal(F.pareceAviso(F.datosAviso(fan, '2026-12-01')), true);
  // Movimientos ya anotados con la fecha y el monto del aviso (no los de LiderBCI, que se anota a mano)
  const movs = [
    { id: 'fan|2026-11-23T20:15|15990|FARMACIAAHUMADA', cuenta: 'fan', fecha: '2026-11-23', hora: '20:15', monto: 15990, tipo: 'compra' },
    { id: 'lider-1', cuenta: 'liderbci', fecha: '2026-11-23', hora: '12:00', monto: 15990, tipo: 'compra' },
    { id: 'fan|otro', cuenta: 'fan', fecha: '2026-11-22', hora: '10:00', monto: 15990, tipo: 'compra' },
  ];
  assert.deepEqual(F.coincidenAviso(movs, F.datosAviso(fan, '2026-12-01')).map((m) => m.id), ['fan|2026-11-23T20:15|15990|FARMACIAAHUMADA']);
  assert.deepEqual(F.coincidenAviso(movs, F.datosAviso('nada', '2026-12-01')), []);
  // Lo que llegó después de enviar el aviso
  const nuevo = { id: 'copec|845067|5000|', cuenta: 'copec', fecha: '2026-11-21', hora: '06:10', monto: 5000, tipo: 'compra' };
  assert.deepEqual(F.movimientosNuevos(movs.map((m) => m.id), movs.concat(nuevo)).map((m) => m.id), ['copec|845067|5000|']);
  assert.deepEqual(F.movimientosNuevos(movs.map((m) => m.id), movs), []);
});
