import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { crearPoolSqlite } from '../testing/poolSqlite.js';
import { ProductoRepository } from '../src/repositories/ProductoRepository.js';
import { RestauranteRepository } from '../src/repositories/RestauranteRepository.js';
import { PedidoRepository } from '../src/repositories/PedidoRepository.js';
import { ProductoService } from '../src/services/ProductoService.js';
import { PedidoService } from '../src/services/PedidoService.js';
import { ItemPedido, Pedido } from '../src/models/Pedido.js';

let pool, servicio, productos, ids;
const base = { restauranteId: 1, categoria: 'Varios', descripcion: 'Producto de prueba para los pedidos', declaracion: true, alergenos: ['Gluten'] };

// Lo que en la API real sale del token
const cliente = { rol: 'cliente', sesion: 1042, mesa: 8 };
const cocina = { rol: 'cocina', restauranteId: 1 };
const mostrador = { rol: 'mostrador', restauranteId: 1 };
const admin = { rol: 'administrador', restauranteId: 1 };

beforeEach(async () => {
  pool = crearPoolSqlite();
  const productoRepo = new ProductoRepository(pool), restauranteRepo = new RestauranteRepository(pool);
  productos = new ProductoService(productoRepo, restauranteRepo);
  servicio = new PedidoService(new PedidoRepository(pool), productoRepo, restauranteRepo);
  ids = {
    burger: (await productos.crear({ ...base, nombre: 'Burger', precio: 28900, ingredientes: ['Pan', 'Carne', 'Cebolla'], modo: 'q' }, 1)).id,
    pasta: (await productos.crear({ ...base, nombre: 'Pasta', precio: 29500, ingredientes: ['Pasta', 'Crema'], modo: 'o' }, 1)).id,
    papas: (await productos.crear({ ...base, nombre: 'Papas', precio: 14500, ingredientes: ['Papa'], modo: 'n' }, 1)).id,
    limonada: (await productos.crear({ ...base, nombre: 'Limonada', precio: 9500, ingredientes: ['Limón'], modo: 'n', disponible: false }, 1)).id
  };
});

const pedido = (items, extra = {}, auth = cliente) => servicio.crear({ restauranteId: 1, items, ...extra }, auth);

test('crea el pedido en "Enviando" y calcula el total en el servidor', async () => {
  const p = await pedido([{ productoId: ids.burger, cantidad: 2 }, { productoId: ids.papas, cantidad: 1, precioUnitario: 1 }]);
  assert.equal(p.estado, 'Enviando');
  assert.equal(p.total, 28900 * 2 + 14500);   // el precio enviado por el cliente (1) se ignora
  assert.equal(p.items.length, 2);
});

test('numera los pedidos por sesión y restaurante: 1042-R1-01, 1042-R1-02...', async () => {
  const a = await pedido([{ productoId: ids.burger, cantidad: 1 }]);
  const b = await pedido([{ productoId: ids.burger, cantidad: 1 }]);
  const c = await pedido([{ productoId: ids.burger, cantidad: 1 }], {}, { rol: 'cliente', sesion: 1043, mesa: 8 });
  assert.equal(a.numero, '1042-R1-01');
  assert.equal(b.numero, '1042-R1-02');
  assert.equal(c.numero, '1043-R1-01');
});

test('el pedido guardado se puede leer de nuevo con sus renglones', async () => {
  const creado = await pedido([{ productoId: ids.burger, cantidad: 2, quitar: ['Cebolla'] }]);
  const leido = await servicio.obtener(creado.id);
  assert.equal(leido.numero, creado.numero);
  assert.deepEqual(leido.items[0].quitar, ['Cebolla']);
  assert.equal(leido.items[0].nombre, 'Burger');
});

test('valida los datos del pedido', async () => {
  await assert.rejects(pedido([]), { name: 'ValidationError' });
  await assert.rejects(pedido([{ productoId: ids.burger, cantidad: 0 }]), { name: 'ValidationError' });
  await assert.rejects(pedido([{ productoId: ids.burger, cantidad: 11 }]), { name: 'ValidationError' });
  await assert.rejects(pedido([{ productoId: ids.burger, cantidad: 1, observacion: 'x'.repeat(141) }]), { name: 'ValidationError' });
  await assert.rejects(pedido([{ productoId: ids.burger, cantidad: 1, observacion: '<script>' }]), { name: 'ValidationError' });
  await assert.rejects(pedido([{ productoId: ids.burger, cantidad: 1 }], { restauranteId: 99 }), { name: 'NotFoundError' });
  await assert.rejects(pedido([{ productoId: 999, cantidad: 1 }]), { name: 'NotFoundError' });
});

test('no deja pedir productos agotados', async () => {
  await assert.rejects(pedido([{ productoId: ids.limonada, cantidad: 1 }]), { name: 'BusinessRuleError', message: /agotado/ });
});

test('respeta el modo de personalización de cada producto', async () => {
  await pedido([{ productoId: ids.burger, cantidad: 1, quitar: ['Cebolla'], observacion: 'sin sal' }]);                       // q: permite ambos
  await pedido([{ productoId: ids.pasta, cantidad: 1, observacion: 'poca sal' }]);                                          // o: solo observación
  await assert.rejects(pedido([{ productoId: ids.pasta, cantidad: 1, quitar: ['Crema'] }]), { name: 'BusinessRuleError' });  // o: no quita
  await assert.rejects(pedido([{ productoId: ids.papas, cantidad: 1, observacion: 'x' }]), { name: 'BusinessRuleError' });   // n: nada
  await assert.rejects(pedido([{ productoId: ids.burger, cantidad: 1, quitar: ['Tomate'] }]), { name: 'ValidationError' });  // no es ingrediente
});

test('la transacción hace rollback: si un renglón falla, no queda nada guardado', async () => {
  const repo = new PedidoRepository(pool);
  const malo = new Pedido({ sesion: 1, mesa: 1, restauranteId: 1, items: [
    new ItemPedido({ productoId: ids.burger, nombre: 'Burger', precioUnitario: 100, cantidad: 1 }),
    new ItemPedido({ productoId: ids.burger, nombre: null, precioUnitario: 100, cantidad: 1 })   // viola NOT NULL
  ] });
  await assert.rejects(repo.crearConItems(malo));
  assert.equal((await repo.listar()).length, 0);
});

test('flujo completo de Cocina con observaciones', async () => {
  const p = await pedido([{ productoId: ids.burger, cantidad: 1, quitar: ['Cebolla'], observacion: 'Alergia a la cebolla' }]);
  await servicio.registrarPago(p.id, true, cliente);
  await assert.rejects(servicio.cambiarEstado(p.id, 'En preparación', cocina), { name: 'BusinessRuleError' });   // falta "leída"
  await servicio.marcarObservacionLeida(p.id, cocina);
  assert.equal((await servicio.cambiarEstado(p.id, 'En preparación', cocina)).estado, 'En preparación');
  assert.equal((await servicio.cambiarEstado(p.id, 'Listo', cocina)).estado, 'Listo');
  assert.equal((await servicio.cambiarEstado(p.id, 'Entregado', mostrador)).estado, 'Entregado');
  assert.equal((await servicio.obtener(p.id)).estado, 'Entregado');   // quedó guardado en la base de datos
  await assert.rejects(servicio.cambiarEstado(p.id, 'Cualquiera', cocina), { name: 'ValidationError' });
});

test('la vista de Cocina solo muestra pedidos pagados, en orden de pago', async () => {
  const a = await pedido([{ productoId: ids.burger, cantidad: 1 }]);
  const b = await pedido([{ productoId: ids.burger, cantidad: 1 }]);
  const c = await pedido([{ productoId: ids.burger, cantidad: 1 }]);   // este nunca se paga
  await servicio.registrarPago(b.id, true, cliente);
  await new Promise((r) => setTimeout(r, 5));
  await servicio.registrarPago(a.id, true, cliente);

  const enCocina = await servicio.listar({ vista: 'cocina' }, cocina);
  assert.deepEqual(enCocina.map((p) => p.numero), [b.numero, a.numero]);
  assert.equal((await servicio.listar({}, admin)).length, 3);
  assert.equal((await servicio.listar({ estado: 'Enviando' }, admin))[0].id, c.id);
});

test('pago no confirmado y reintento', async () => {
  const p = await pedido([{ productoId: ids.burger, cantidad: 1 }]);
  assert.equal((await servicio.registrarPago(p.id, false, cliente)).estado, 'Pago no confirmado');
  assert.equal((await servicio.registrarPago(p.id, true, cliente)).estado, 'En espera');
  await assert.rejects(servicio.registrarPago(p.id, 'tal vez', cliente), { name: 'ValidationError' });
});

test('cancelación: cliente solo en "En espera"; administrador con motivo', async () => {
  const a = await pedido([{ productoId: ids.burger, cantidad: 1 }]);
  await servicio.registrarPago(a.id, true, cliente);
  assert.equal((await servicio.cancelar(a.id, {}, cliente)).estado, 'Cancelado');

  const b = await pedido([{ productoId: ids.burger, cantidad: 1 }]);
  await servicio.registrarPago(b.id, true, cliente);
  await servicio.cambiarEstado(b.id, 'En preparación', cocina);
  await assert.rejects(servicio.cancelar(b.id, {}, cliente), { name: 'BusinessRuleError' });
  const cancelado = await servicio.cancelar(b.id, { motivo: 'Se agotó la carne' }, admin);
  assert.equal(cancelado.motivoCancelacion, 'Se agotó la carne');
  assert.equal((await servicio.obtener(b.id)).estado, 'Cancelado');
});

// ---------- PRUEBAS DE SEGURIDAD (autorización por rol, sesión y restaurante) ----------

test('SEGURIDAD: la sesión y la mesa salen del token, no del cuerpo', async () => {
  const p = await pedido([{ productoId: ids.burger, cantidad: 1 }], { sesion: 9999, mesa: 50 });
  assert.equal(p.sesion, 1042);
  assert.equal(p.mesa, 8);
});

test('SEGURIDAD: un cliente que envía origen "administrador" sigue siendo cliente', async () => {
  const p = await pedido([{ productoId: ids.burger, cantidad: 1 }]);
  await servicio.registrarPago(p.id, true, cliente);
  await servicio.cambiarEstado(p.id, 'En preparación', cocina);
  // En preparación el cliente no puede cancelar; el origen falso del cuerpo no cambia eso
  await assert.rejects(
    servicio.cancelar(p.id, { origen: 'administrador', motivo: 'quiero cancelar' }, cliente),
    { name: 'BusinessRuleError' }
  );
  assert.equal((await servicio.obtener(p.id)).estado, 'En preparación');
});

test('SEGURIDAD: un cliente no accede a pedidos de otra sesión (403)', async () => {
  const p = await pedido([{ productoId: ids.burger, cantidad: 1 }]);
  const otro = { rol: 'cliente', sesion: 2000, mesa: 3 };
  await assert.rejects(servicio.obtenerAutorizado(p.id, otro), { name: 'ForbiddenError' });
  await assert.rejects(servicio.registrarPago(p.id, true, otro), { name: 'ForbiddenError' });
  await assert.rejects(servicio.cancelar(p.id, {}, otro), { name: 'ForbiddenError' });
});

test('SEGURIDAD: cada rol solo cambia los estados que le corresponden (403)', async () => {
  const p = await pedido([{ productoId: ids.burger, cantidad: 1 }]);
  await servicio.registrarPago(p.id, true, cliente);
  await assert.rejects(servicio.cambiarEstado(p.id, 'Entregado', cocina), { name: 'ForbiddenError' });
  await assert.rejects(servicio.cambiarEstado(p.id, 'En preparación', mostrador), { name: 'ForbiddenError' });
  await assert.rejects(servicio.cambiarEstado(p.id, 'En preparación', cliente), { name: 'ForbiddenError' });
  await assert.rejects(servicio.cancelar(p.id, {}, cocina), { name: 'ForbiddenError' });
});

test('SEGURIDAD: el personal no toca pedidos de otro restaurante (403)', async () => {
  const p = await pedido([{ productoId: ids.burger, cantidad: 1 }]);
  await servicio.registrarPago(p.id, true, cliente);
  const cocinaAjena = { rol: 'cocina', restauranteId: 2 };
  const adminAjeno = { rol: 'administrador', restauranteId: 2 };
  await assert.rejects(servicio.cambiarEstado(p.id, 'En preparación', cocinaAjena), { name: 'ForbiddenError' });
  await assert.rejects(servicio.marcarObservacionLeida(p.id, cocinaAjena), { name: 'ForbiddenError' });
  await assert.rejects(servicio.cancelar(p.id, { motivo: 'prueba' }, adminAjeno), { name: 'ForbiddenError' });
  assert.deepEqual(await servicio.listar({}, adminAjeno), []);   // ni siquiera lo ve en su lista
});