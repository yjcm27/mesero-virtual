import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ProductoController } from '../src/controllers/ProductoController.js';
import { PedidoController } from '../src/controllers/PedidoController.js';
import { manejarErrores } from '../src/middlewares/manejarErrores.js';
import { ValidationError, NotFoundError } from '../src/errors/AppError.js';

const admin = { rol: 'administrador', restauranteId: 1 };

// Una "respuesta" falsa para probar los controladores sin levantar Express
function respuestaFalsa() {
  return {
    codigo: 200, cuerpo: undefined, terminada: false,
    status(c) { this.codigo = c; return this; },
    json(b) { this.cuerpo = b; return this; },
    end() { this.terminada = true; return this; }
  };
}

test('ProductoController.crear responde 201 con el producto creado', async () => {
  const servicio = { crear: async (datos) => ({ id: 7, ...datos }) };
  const res = respuestaFalsa();
  await new ProductoController(servicio).crear({ body: { nombre: 'X' }, auth: admin }, res, () => assert.fail('no debía fallar'));
  assert.equal(res.codigo, 201);
  assert.equal(res.cuerpo.id, 7);
});

test('ProductoController pasa el restaurante del token al servicio', async () => {
  let recibido;
  const servicio = { crear: async (datos, restauranteId) => { recibido = restauranteId; return { id: 1 }; } };
  await new ProductoController(servicio).crear({ body: {}, auth: { rol: 'administrador', restauranteId: 3 } }, respuestaFalsa(), () => {});
  assert.equal(recibido, 3);
});

test('los errores del servicio se pasan al manejador con next()', async () => {
  const servicio = { crear: async () => { throw new ValidationError('mal'); } };
  let recibido;
  await new ProductoController(servicio).crear({ body: {}, auth: admin }, respuestaFalsa(), (e) => { recibido = e; });
  assert.equal(recibido.name, 'ValidationError');
});

test('ProductoController.eliminar responde 204 sin contenido', async () => {
  const res = respuestaFalsa();
  await new ProductoController({ eliminar: async () => {} }).eliminar({ params: { id: '3' }, auth: admin }, res, () => {});
  assert.equal(res.codigo, 204);
  assert.equal(res.terminada, true);
});

test('PedidoController pasa los filtros, el cuerpo y el token al servicio', async () => {
  const llamadas = [];
  const servicio = {
    listar: async (q, auth) => { llamadas.push(['listar', q, auth.rol]); return []; },
    cambiarEstado: async (id, estado, auth) => { llamadas.push(['estado', id, estado, auth.rol]); return { id, estado }; },
    cancelar: async (id, cuerpo, auth) => { llamadas.push(['cancelar', id, cuerpo, auth.rol]); return {}; }
  };
  const c = new PedidoController(servicio);
  const cocina = { rol: 'cocina', restauranteId: 1 };
  await c.listar({ query: { vista: 'cocina' }, auth: cocina }, respuestaFalsa(), () => {});
  await c.cambiarEstado({ params: { id: '5' }, body: { estado: 'Listo' }, auth: cocina }, respuestaFalsa(), () => {});
  await c.cancelar({ params: { id: '5' }, body: { motivo: 'x' }, auth: admin }, respuestaFalsa(), () => {});
  assert.deepEqual(llamadas, [
    ['listar', { vista: 'cocina' }, 'cocina'],
    ['estado', '5', 'Listo', 'cocina'],
    ['cancelar', '5', { motivo: 'x' }, 'administrador']
  ]);
});

test('manejarErrores traduce cada tipo de error a su código HTTP', () => {
  let res = respuestaFalsa();
  manejarErrores(new NotFoundError('no existe'), {}, res, () => {});
  assert.equal(res.codigo, 404);
  assert.deepEqual(res.cuerpo, { error: 'no existe' });

  res = respuestaFalsa();
  manejarErrores(Object.assign(new Error('x'), { type: 'entity.parse.failed' }), {}, res, () => {});
  assert.equal(res.codigo, 400);

  res = respuestaFalsa();
  const original = console.error; console.error = () => {};
  manejarErrores(new Error('falla interna secreta'), {}, res, () => {});
  console.error = original;
  assert.equal(res.codigo, 500);
  assert.equal(res.cuerpo.error, 'Error interno del servidor.');   // no filtra detalles internos
});