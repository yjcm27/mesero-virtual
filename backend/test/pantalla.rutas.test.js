import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { crearRutasPedido } from '../src/routes/pedidoRoutes.js';
import { crearRutasAuth } from '../src/routes/authRoutes.js';
import { firmarToken } from '../src/middlewares/auth.js';
import { crearRutasUsuario } from '../src/routes/usuarioRoutes.js';
import { crearRutasProducto } from '../src/routes/productoRoutes.js';
import { crearRutasRestaurante } from '../src/routes/restauranteRoutes.js';

process.env.JWT_SECRET = 'secreto-solo-para-pruebas';

// Controlador falso: si la petición pasa la seguridad, responde 200
const controlador = new Proxy({}, { get: () => (req, res) => res.json({ ok: true }) });
let servidor, url;

before(async () => {
  const app = express();
  app.use('/auth', crearRutasAuth(controlador));
  app.use('/pedidos', crearRutasPedido(controlador));
  app.use('/usuarios', crearRutasUsuario(controlador));
  app.use('/productos', crearRutasProducto(controlador));
  app.use('/restaurantes', crearRutasRestaurante(controlador));
  await new Promise((r) => { servidor = app.listen(0, '127.0.0.1', r); });
  url = `http://127.0.0.1:${servidor.address().port}`;
});

after(() => { servidor.closeAllConnections(); servidor.close(); });

async function estado(metodo, ruta, rol) {
  const headers = rol ? { authorization: `Bearer ${firmarToken({ rol, restauranteId: 1 }, '1h')}` } : {};
  return (await fetch(url + ruta, { method: metodo, headers })).status;
}

test('RUTAS: /pedidos/listos sin token responde 401', async () => {
  assert.equal(await estado('GET', '/pedidos/listos'), 401);
});

test('RUTAS: pantalla, mostrador y administrador pueden ver los listos', async () => {
  for (const rol of ['pantalla', 'mostrador', 'administrador']) {
    assert.equal(await estado('GET', '/pedidos/listos', rol), 200, rol);
  }
});

test('RUTAS: cliente y cocina reciben 403 en /pedidos/listos', async () => {
  for (const rol of ['cliente', 'cocina']) {
    assert.equal(await estado('GET', '/pedidos/listos', rol), 403, rol);
  }
});

test('RUTAS: el rol pantalla recibe 403 en las demás rutas de pedidos y auth', async () => {
  const rutas = [
    ['POST', '/pedidos'], ['GET', '/pedidos'], ['GET', '/pedidos/1'],
    ['PATCH', '/pedidos/1/pago'], ['PATCH', '/pedidos/1/observacion-leida'],
    ['PATCH', '/pedidos/1/estado'], ['PATCH', '/pedidos/1/cancelar'], ['POST', '/auth/pantalla']
  ];
  for (const [metodo, ruta] of rutas) {
    assert.equal(await estado(metodo, ruta, 'pantalla'), 403, `${metodo} ${ruta}`);
  }
});

test('RUTAS: el rol pantalla recibe 403 en usuarios, productos y restaurante', async () => {
  const rutas = [
    ['GET', '/usuarios'], ['POST', '/usuarios'],
    ['PATCH', '/usuarios/yo/password'], ['PATCH', '/usuarios/1/password'],
    ['POST', '/productos'], ['PUT', '/productos/1'],
    ['PATCH', '/productos/1/disponibilidad'], ['DELETE', '/productos/1'],
    ['PATCH', '/restaurantes/1/config']
  ];
  for (const [metodo, ruta] of rutas) {
    assert.equal(await estado(metodo, ruta, 'pantalla'), 403, `${metodo} ${ruta}`);
  }
});
