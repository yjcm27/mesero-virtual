import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearPoolSqlite } from '../testing/poolSqlite.js';
import { ProductoRepository } from '../src/repositories/ProductoRepository.js';
import { RestauranteRepository } from '../src/repositories/RestauranteRepository.js';
import { PedidoRepository } from '../src/repositories/PedidoRepository.js';
import { ProductoService } from '../src/services/ProductoService.js';
import { PedidoService } from '../src/services/PedidoService.js';
import { AuthService } from '../src/services/AuthService.js';
import { autenticar } from '../src/middlewares/auth.js';

process.env.JWT_SECRET = 'secreto-solo-para-pruebas';
process.env.JWT_EXPIRA_PANTALLA = '1h';

const cliente = { rol: 'cliente', sesion: 1042, mesa: 8 };
const cocina = { rol: 'cocina', restauranteId: 1 };
const mostrador = { rol: 'mostrador', restauranteId: 1 };

// Base en memoria con un pedido del restaurante 1 ya en estado "Listo"
async function prepararPedidoListo() {
  const pool = crearPoolSqlite();
  const productoRepo = new ProductoRepository(pool), restauranteRepo = new RestauranteRepository(pool);
  const productos = new ProductoService(productoRepo, restauranteRepo);
  const servicio = new PedidoService(new PedidoRepository(pool), productoRepo, restauranteRepo);
  const producto = await productos.crear({
    restauranteId: 1, nombre: 'Burger', categoria: 'Varios', descripcion: 'Producto de prueba para la pantalla',
    precio: 28900, ingredientes: ['Pan'], modo: 'n', alergenos: ['Gluten'], declaracion: true
  }, 1);
  const pedido = await servicio.crear({ restauranteId: 1, items: [{ productoId: producto.id, cantidad: 1 }] }, cliente);
  await servicio.registrarPago(pedido.id, true, cliente);
  await servicio.cambiarEstado(pedido.id, 'En preparación', cocina);
  await servicio.cambiarEstado(pedido.id, 'Listo', cocina);
  return { servicio, pedido };
}

test('PANTALLA: la lista de listos solo trae id, numero y listoEn', async () => {
  const { servicio, pedido } = await prepararPedidoListo();
  const lista = await servicio.listarListos({ rol: 'pantalla', restauranteId: 1 });
  assert.equal(lista.length, 1);
  assert.equal(lista[0].numero, pedido.numero);
  assert.deepEqual(Object.keys(lista[0]).sort(), ['id', 'listoEn', 'numero']);
});

test('PANTALLA: no ve los pedidos de otro restaurante', async () => {
  const { servicio } = await prepararPedidoListo();
  assert.deepEqual(await servicio.listarListos({ rol: 'pantalla', restauranteId: 2 }), []);
});

test('PANTALLA: el token lleva solo el rol y el restaurante de quien lo pide', () => {
  const { token } = new AuthService({}).emitirTokenPantalla(mostrador);
  const req = { headers: { authorization: `Bearer ${token}` } };
  autenticar(req, {}, () => {});
  assert.equal(req.auth.rol, 'pantalla');
  assert.equal(req.auth.restauranteId, 1);
  assert.equal(req.auth.sesion, undefined);
});

test('PANTALLA: cliente, cocina y la propia pantalla no pueden emitir el token (403)', () => {
  const servicio = new AuthService({});
  for (const auth of [cliente, cocina, { rol: 'pantalla', restauranteId: 1 }]) {
    assert.throws(() => servicio.emitirTokenPantalla(auth), { name: 'ForbiddenError' });
  }
});
