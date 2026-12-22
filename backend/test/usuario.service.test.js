import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { crearPoolSqlite } from '../testing/poolSqlite.js';
import { UsuarioRepository } from '../src/repositories/UsuarioRepository.js';
import { UsuarioService } from '../src/services/UsuarioService.js';

let servicio, repo, adminId, cocinaId, adminAjenoId;
const admin = () => ({ rol: 'administrador', restauranteId: 1, usuarioId: adminId });
const adminAjeno = () => ({ rol: 'administrador', restauranteId: 2, usuarioId: adminAjenoId });

beforeEach(async () => {
  const pool = crearPoolSqlite();
  repo = new UsuarioRepository(pool);
  servicio = new UsuarioService(repo);
  const h = await bcrypt.hash('ClaveActual1', 4);
  adminId = await repo.crear(1, 'administrador_r1', h, 'administrador');
  cocinaId = await repo.crear(1, 'cocina_r1', h, 'cocina');
  adminAjenoId = await repo.crear(2, 'administrador_r2', h, 'administrador');
});

test('USUARIOS: el administrador crea cocina y mostrador en SU restaurante', async () => {
  const c = await servicio.crear({ usuario: 'Mostrador_Nuevo', password: 'Clave12345', rol: 'mostrador', restauranteId: 2 }, admin());
  assert.equal(c.restauranteId, 1);            // el restaurante del cuerpo se ignora
  assert.equal(c.usuario, 'mostrador_nuevo');
  const guardado = await repo.buscarPorUsuario('mostrador_nuevo');
  assert.notEqual(guardado.password_hash, 'Clave12345');   // se guarda cifrada
});

test('USUARIOS: no se pueden crear administradores (403)', async () => {
  await assert.rejects(servicio.crear({ usuario: 'admin_falso', password: 'Clave12345', rol: 'administrador' }, admin()), { name: 'ForbiddenError' });
});

test('USUARIOS: solo el administrador crea o lista cuentas (403)', async () => {
  const cocina = { rol: 'cocina', restauranteId: 1 };
  await assert.rejects(servicio.crear({ usuario: 'otra_cuenta', password: 'Clave12345', rol: 'cocina' }, cocina), { name: 'ForbiddenError' });
  await assert.rejects(servicio.listar({ rol: 'cliente', sesion: 1 }), { name: 'ForbiddenError' });
});

test('USUARIOS: usuario repetido (409) y datos inválidos (400)', async () => {
  await assert.rejects(servicio.crear({ usuario: 'cocina_r1', password: 'Clave12345', rol: 'cocina' }, admin()), { name: 'ConflictError' });
  await assert.rejects(servicio.crear({ usuario: 'ab', password: 'Clave12345', rol: 'cocina' }, admin()), { name: 'ValidationError' });
  await assert.rejects(servicio.crear({ usuario: 'cuenta_ok', password: 'corta', rol: 'cocina' }, admin()), { name: 'ValidationError' });
});

test('USUARIOS: la lista solo trae su restaurante y nunca el hash', async () => {
  const lista = await servicio.listar(admin());
  assert.equal(lista.length, 2);
  assert.ok(lista.every((u) => !('password_hash' in u)));
  assert.equal((await servicio.listar(adminAjeno())).length, 1);
});

test('PASSWORD: el administrador cambia la suya solo si conoce la actual', async () => {
   await assert.rejects(servicio.cambiarPropia({ actual: 'incorrecta', nueva: 'NuevaClave123' }, admin()), { name: 'ValidationError' });
  await servicio.cambiarPropia({ actual: 'ClaveActual1', nueva: 'NuevaClave123' }, admin());
  const u = await repo.buscarPorUsuario('administrador_r1');
  assert.ok(await bcrypt.compare('NuevaClave123', u.password_hash));
});

test('PASSWORD: cambia la de cocina/mostrador de su restaurante, no la de otros (403)', async () => {
  await servicio.cambiarDeOtro(cocinaId, { nueva: 'ClaveNueva123' }, admin());
  const u = await repo.buscarPorUsuario('cocina_r1');
  assert.ok(await bcrypt.compare('ClaveNueva123', u.password_hash));
  await assert.rejects(servicio.cambiarDeOtro(cocinaId, { nueva: 'ClaveNueva123' }, adminAjeno()), { name: 'ForbiddenError' });   // otro restaurante
  await assert.rejects(servicio.cambiarDeOtro(adminAjenoId, { nueva: 'ClaveNueva123' }, admin()), { name: 'ForbiddenError' });    // otro administrador
  await assert.rejects(servicio.cambiarDeOtro(9999, { nueva: 'ClaveNueva123' }, admin()), { name: 'NotFoundError' });
});