# Finanzas

App de dinero del plan de 5 apps (pablocarvallo/casa → plan/plan-5-apps.md), con el diseño Domésticas 27. Publicada en
**https://pablocarvallo.github.io/finanzas/**. Convive un mes con FAN, Master, LiderBCI, Copec, Pagos del mes, Mesadas y
Mis créditos.

## Pestañas

- **Resumen**: arriba, ingresos, gastos y disponible del mes, con «Disponible cuenta corriente» bajo la cifra (ver
  «Reglas») y el botón «Nuevo registro» para anotar un ingreso o un gasto (el tipo se elige al anotarlo; al tocar ingresos o gastos se abre el detalle del mes, con los meses anteriores,
  y al final del detalle **Borrar gastos hasta una fecha**); después, las cuatro cuentas con su
  total, avisos, mesadas y créditos, y los últimos movimientos. Desde ahí se abren Mesadas y Mis créditos.
- **Cuentas**: FAN, Master, LiderBCI y Copec con su saldo, utilizado o total del periodo y movimientos. Master se lleva
  como el estado de cuenta del banco (ver «Master» más abajo): después del cuadro principal van «Por pagar», el resumen
  de la facturación en curso y los movimientos de cada facturación, los estados de cuenta cerrados y, al final, las
  compras en cuotas. LiderBCI: al tocar «Puntos» en el recuadro se abre su
  detalle, con canjes y ajustes. Se anotan movimientos a mano y se ajusta el punto de partida. En FAN, Master y Copec,
  **Pegar aviso** (ver «Reglas»). En FAN y Copec, al final de sus movimientos, **Borrar hasta una fecha** (ver «Reglas»).
- **Pagos**: pagos del mes en dos secciones, mes nuevo e historial.
- **Mesadas**: aportes a Piti y Emi con su asunto, totales por hija y del mes, historial. Las transferencias a ellas se
  preguntan una por una: cada transferencia a alguien llamado Josefina o Emilia aparece en «Transferencias por asignar»
  (y en «Por completar» del Resumen) para decir si es de Piti, de Emi o de nadie, porque no todas son mesada (desde la
  1.13.0; no se recuerda nada para la persona). Las transferencias a cualquier otra persona quedan como «no es mesada»
  sin preguntar (desde la 1.12.0). Al final del historial, **Borrar
  aportes hasta una fecha**.
- **Mis créditos**: consumo, hipotecario (UF) y deudas con abonos; pagos de cuota, abonos, saldo y término estimado.
  Al tocar un crédito se abre su página a pantalla completa (sin la barra de pestañas): saldo, anillo con las cuotas
  pagadas (o la parte abonada), barra de la deuda pagada, detalle, pagos o abonos registrados y sus botones. «‹ Mis
  créditos» o deslizar desde el borde izquierdo vuelve a la lista.
- **Ajustes**: conexión, traer datos de las apps antiguas, apariencia (skin Vidrio o Tinta electrónica, tema y vidrio) y
  datos: copiar respaldo y **borrar meses anteriores** (ver «Reglas»).

Gastos médicos queda fuera de Finanzas: es una app independiente (pablocarvallo/cigna), por decisión del 24 nov 2026.

## Datos

En el repositorio privado pablocarvallo/datos, a través de domesticas-api con la llave de cada iPhone:

- `cuentas.json`: punto de partida de cada cuenta (`saldo_inicial` de FAN y Copec con fecha y hora, `periodo_desde` y
  `puntos_movimientos` de LiderBCI, la terminación de la cuenta FAN) y, en Master, `cupo`, `inicio`, `deuda_inicial`,
  `facturaciones` (las cerradas, con lo que informa el banco), `cuotas` (compras en cuotas anteriores al inicio) y
  `proximo_cierre`.
- `movimientos/AAAA-MM.json`: los movimientos del mes. Los avisos del banco y de Copec llegan solos (tarea «Leer avisos»);
  la app agrega los anotados a mano. Los de `cuenta: "flujo"` no son de ninguna cuenta: ingresos y gastos anotados a mano
  y las transferencias de fondos del Banco de Chile, que llegan por aviso (`tef|<ID>`). Un movimiento de aviso tiene el id del lector (`fan|…`, `master|…`, `copec|…`), así
  el mismo movimiento traído de un respaldo antiguo no se repite.
- `pagos.json`: secciones con sus pagos, título del mes e historial.
- `mesadas.json`: aportes `{ id, hija, monto, asunto, fecha, registrado }`.
- `creditos.json`: créditos con sus pagos de cuota y abonos (mismos campos de la app Mis créditos, en minúsculas con «_»).
  `suma_gasto`: si sus pagos suman a los gastos del mes (sin el campo: sí, salvo las deudas con abonos). Cada pago de
  cuota guarda `{ fecha, monto }`, con el monto en pesos.

Cada registro es un cambio (`calculos.js` → `aplicar`) que se ve al tiro y espera en el iPhone hasta guardarse; si otro
dispositivo o la tarea de avisos guardó antes, la app vuelve a leer y aplica de nuevo.

## Reglas

Las de las apps antiguas (pruebas en `pruebas/calculos.test.js`):

- FAN y Copec: saldo ajustado + entradas − salidas desde ese momento. FAN sigue una sola cuenta (su terminación).
- Master: ver la sección «Master».
- LiderBCI: compras − abonos y devoluciones del periodo; puntos 6 % Lider, 0 % Jumbo, Unimarc, Tottus, Santa Isabel, El 9
  y Don Salva, 1 % el resto; «Cerrar periodo» guarda los puntos.
- Pagos: avisa los pendientes de inicio de mes desde el día 5 y los de mitad de mes desde el 20.
- Mesadas: lo entregado en el mes se ve en el Resumen.
- Ingresos y gastos del mes (`flujoMes`): ingresos = los anotados a mano; gastos = lo que salió de FAN (de su cuenta) y
  de Copec, menos las devoluciones, + las transferencias a otras personas + los pagos de tarjeta + los gastos anotados a
  mano + los pagos de cuota (y abonos) de Mis créditos con `suma_gasto` (Hipotecario, SCO y BCH; Flor batería y Polla
  no, porque se pagan por transferencia), por el monto en pesos anotado al registrar el pago (si falta, la cuota en
  pesos; en UF, 0). Las compras con Master y LiderBCI no cuentan (tarjetas de crédito): cuenta el pago de Master, que llega con el
  comprobante de pago del banco y queda como `pago` de Master (baja el utilizado y lo que falta por pagar); el pago en
  dólares, que Master no lleva, llega como gasto con `tarjeta`. Tampoco cuentan los depósitos en FAN, los abonos a
  Copec ni las transferencias a cuentas propias (el lector no las registra). Disponible = ingresos − gastos. Las Mesadas no se suman aparte: se pagan por
  transferencia, que ya cuenta como gasto.
- Copec es una cuenta aparte, con saldo propio (desde la 1.13.0): la transferencia a Copec se anota como abono en Copec
  (el lector no registra las transferencias a cuentas propias) y no es gasto; los gastos son las compras con Copec. En el
  detalle del mes se ve cuánto se transfirió a Copec (`aCopec`).
- Disponible cuenta corriente (`disponibleCuentaCorriente`) = ingresos − gastos − saldo de FAN + compras con Copec −
  transferencias a Copec del mes: la transferencia a Copec baja la cuenta corriente y las compras con Copec no.
- Mesadas por transferencia: en `mesadas.json`, `destinatarios` ({ CLAVE: { nombre, hija } }, hija '' si no es mesada)
  dice de quién es cada destinatario (si el nombre tiene Josefina o Emilia, `puedeSerMesada`, no se usa: se pregunta
  por cada transferencia; sin asignar, no es mesada); el aporte de una transferencia lleva `origen: "transferencia"` y `mov` (id del
  movimiento). `no_mesada` guarda las transferencias cuyo aporte se eliminó, para no volver a agregarlo. La tarea «Leer
  avisos» anota sola la mesada de cada transferencia nueva a un destinatario asignado.
- Mis créditos: saldo = valor presente de las cuotas que faltan + ajuste, redondeado a $10.000 (total de consumo a
  $100.000); hipotecario en UF, fuera del total; deudas con abonos = pendiente − abonos.
- Borrar meses anteriores (`planBorrarMeses`, Ajustes → Datos): se elige hasta qué mes borrar y se eliminan, por id, los
  movimientos anteriores al día 1 del mes siguiente que ya no cambian lo que se ve hoy. FAN, Copec y la cuenta «flujo»:
  todos; si el saldo de partida de FAN o Copec era anterior, pasa a ese día 1 con el saldo que tenía la cuenta (el saldo
  de hoy no cambia). LiderBCI: los anteriores al periodo abierto. Master: los anteriores a su inicio y los de las
  facturaciones cerradas que terminaron antes de ese día, que quedan con `movimientos_borrados` (solo el monto facturado,
  sin detalle ni diferencia, y no se pueden reabrir); se quedan los que cuentan en el cupo utilizado, los de facturaciones
  que no han cerrado y las compras en cuotas con cuotas en una facturación posterior. La app lee la lista de meses de
  GitHub (`GET /api/datos?carpeta=movimientos`), así también se borran meses que el iPhone no tenía cargados. Pagos del
  mes, Mesadas (también los aportes que vinieron de transferencias) y Mis créditos no se tocan.
- Borrar hasta una fecha (`planBorrarHasta`): en FAN, Copec, Mesadas y Gastos se elige un día y se borran, por id, los
  registros de ese día y de los anteriores. FAN y Copec: todos sus movimientos (en FAN, también los de otra
  terminación); si el saldo de partida era anterior, pasa al día siguiente (00:00) con el saldo que tenía la cuenta, así
  el saldo de hoy no cambia, y por eso se puede elegir hasta ayer. Gastos: los de la cuenta «flujo» que son gasto
  (anotados a mano y pagos de tarjeta que llegan como gasto) y las transferencias; los ingresos se quedan, y también
  los aportes de Mesadas que vinieron de esas transferencias. Mesadas: los aportes (`borrarAportes`); si un aporte vino
  de una transferencia, la transferencia pasa a `no_mesada` para que no se vuelva a anotar. Como «Borrar meses
  anteriores», revisa los meses guardados en GitHub, también los que el iPhone no tenía cargados.

- Pegar aviso (FAN, Master y Copec, desde la versión 1.11.0): para un correo de aviso que no llegó solo. La app no lee
  el texto: lo envía a `POST /api/aviso` de domesticas-api con la llave del iPhone (`{ fuente, asunto: '', texto }`),
  igual que Atajos, y la tarea «Leer avisos» lo convierte en movimiento con el lector único, con el mismo id que si
  hubiera llegado el correo. `fuenteAviso` decide la fuente por el texto (primero Banco de Chile, después Copec Pay; si
  no se reconoce, la de la cuenta). `datosAviso` saca las fechas y los montos: el texto debe traer al menos uno de cada
  uno. Antes de enviar, `coincidenAviso` busca en los meses de esas fechas (leídos de GitHub) movimientos con la misma
  fecha y el mismo monto y los muestra («Enviar igual» o cancelar). Después de enviar, la app revisa esos meses cada 10
  segundos hasta que aparece el movimiento (`movimientosNuevos`), por hasta 4 minutos (1 minuto si ese mismo texto ya se
  había enviado, porque la función no lo guarda de nuevo). Si se cierra la hoja, el resultado se avisa abajo.

## Master

Se lleva igual que el estado de cuenta del Banco de Chile, por **facturaciones**: cada una va del día siguiente al cierre
anterior hasta su cierre y se nombra por el mes del cierre (noviembre 2026: del 23 oct al 20 nov). Empieza desde un
estado de cuenta: el código `{"app":"master-estado", …}` (Cuentas → Master → «Empezar desde el estado de cuenta», o
Ajustes → Traer datos) trae el cupo, el cupo utilizado, el monto facturado con todo su detalle y las compras en cuotas
que se siguen cobrando. También se puede empezar escribiendo solo las cifras. Desde el día siguiente al cierre cuentan
los movimientos que llegan por aviso o se anotan; los anteriores ya no se usan. La lectura de los correos no cambia.

- **Total a pagar** = saldo anterior (monto facturado de la facturación anterior) + pagos + compras Titular + compras
  Adicional + cuotas + cargos y abonos, con pagos y abonos en negativo. Es la cuenta del banco (A + B + C + D + E + F + G).
- **Titular / Adicional**: solo las compras a una cuota; lo elegido al anotar o, si no, la terminación del aviso
  (`tarjetas` en `cuentas.json`: ****9908 Titular, ****4526 Adicional).
- **Cuotas**: las compras en cuotas son una categoría aparte, sin Titular ni Adicional. Ocupan todo su monto en el cupo
  desde la compra y se cobran una cuota por facturación desde la **siguiente** a la de la compra (en el estado de cuenta
  de la compra aparecen como 00/03), salvo que se elija otra (`primera`). Cada cuota se redondea al peso y la última
  ajusta el total (200.000 en 3: 66.667, 66.667 y 66.666); si la compra tiene interés se anota `valor_cuota`.
- **Pagos y abonos**: `pago` es el pago de la tarjeta; `abono` (y `devolucion`, que llega por aviso) es una devolución o
  reversa. Los dos bajan la deuda, pero van en bloques distintos. `cargo`: comisiones, impuestos, intereses, seguros.
- **Cupo utilizado** = `deuda_inicial` + compras (todo su monto) + cargos − pagos − abonos desde su fecha. Disponible =
  cupo − utilizado. «Por pagar» = último monto facturado − pagos hechos después de su cierre.
- **Cierre**: si no se indica `proximo_cierre`, se estima el mismo día del último cierre, un mes después. «Cerrar con el
  estado de cuenta» guarda la fecha de cierre, la de pago, el monto facturado y el cupo utilizado del banco; el
  utilizado pasa a ser `deuda_inicial` desde el día siguiente. Si el banco no cuadra con lo calculado, el estado de
  cuenta muestra la diferencia. La última facturación cerrada se puede reabrir (no la del inicio).
- **Excel**: el estado de cuenta de cualquier facturación, con el resumen por bloque y el detalle (`excel.js`, sin
  bibliotecas), con fórmulas en los totales.

`resumen.json` (widgets) usa los mismos cálculos: `herramientas/finanzas-calculos.mjs` en pablocarvallo/datos es una copia
de `calculos.js`; actualizarla al cambiar las reglas.

## Mantener

- Diseño: `python3 ../casa/herramientas/aplicar-diseno27.py index.html` copia `casa/diseno27/` entre las marcas `D27`.
- Pruebas: `TZ=America/Santiago node --test pruebas/*.test.js`.
- Al publicar, subir `VERSION` en `calculos.js` (y `CACHE` en `sw.js`): la app se recarga sola al abrirse.
