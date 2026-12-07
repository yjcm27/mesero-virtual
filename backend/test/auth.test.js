import { test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { autenticar, exigirRol, mismoRestaurante, firmarToken } from '../src/middlewares/auth.js';
import { AuthService } from '../src/services/AuthService.js';

process.env.JWT_SECRET = 'secreto-solo-para-pruebas';
process.env.JWT_EXPIRA_PERSONAL = '1h';

function resFalsa() {
  return {
    codigo: 200, cuerpo: undefined,
    status(c) { this.codigo = c; return this; },
    json(b) { this.cuerpo = b; return this; }
  };
}
// Ejecuta un middleware y dice si dejó pasar (next) o respondió
function correr(mw, req) {
  const res = resFalsa();
  let paso = false;
  mw(req, res, () => { paso = true; });
  return { res, paso };
}

test('AUTH: sin token responde 401', () => {
  const { res, paso } = correr(autenticar, { headers: {} });
  assert.equal(paso, false);
  assert.equal(res.codigo, 401);
});

test('AUTH: un token falso o manipulado responde 401', () => {
  const falso = correr(autenticar, { headers: { authorization: 'Bearer abc.def.ghi' } });
  assert.equal(falso.res.codigo, 401);
  const otro = firmarToken({ rol: 'administrador' }, '1h').slice(0, -3) + 'xyz';
  assert.equal(correr(autenticar, { headers: { authorization: `Bearer ${otro}` } }).res.codigo, 401);
});

test('AUTH: un token vencido responde 401', () => {
  const vencido = firmarToken({ rol: 'cocina', restauranteId: 1 }, -10);
  assert.equal(correr(autenticar, { headers: { authorization: `Bearer ${vencido}` } }).res.codigo, 401);
});

test('AUTH: un token válido deja pasar y llena req.auth con el rol', () => {
  const token = firmarToken({ rol: 'cocina', restauranteId: 1 }, '1h');
  const req = { headers: { authorization: `Bearer ${token}` } };
  const { paso } = correr(autenticar, req);
  assert.equal(paso, true);
  assert.equal(req.auth.rol, 'cocina');
  assert.equal(req.auth.restauranteId, 1);
});

test('ROL: un rol no permitido responde 403 y uno permitido pasa', () => {
  const soloAdmin = exigirRol('administrador');
  const cocina = correr(soloAdmin, { auth: { rol: 'cocina' } });
  assert.equal(cocina.paso, false);
  assert.equal(cocina.res.codigo, 403);
  assert.equal(correr(soloAdmin, { auth: { rol: 'administrador' } }).paso, true);
  assert.equal(correr(soloAdmin, { auth: { rol: 'cliente' } }).res.codigo, 403);
});

test('ROL: el cliente no puede declararse administrador en el cuerpo', () => {
  const req = { auth: { rol: 'cliente', sesion: 1 }, body: { rol: 'administrador', origen: 'administrador' } };
  const { res, paso } = correr(exigirRol('administrador'), req);
  assert.equal(paso, false);
  assert.equal(res.codigo, 403);
});

test('RESTAURANTE: el personal de otro restaurante responde 403', () => {
  const mw = mismoRestaurante((req) => req.params.id);
  assert.equal(correr(mw, { auth: { restauranteId: 1 }, params: { id: '2' } }).res.codigo, 403);
  assert.equal(correr(mw, { auth: { restauranteId: 1 }, params: { id: '1' } }).paso, true);
});

test('LOGIN: credenciales correctas devuelven token con el rol de la base de datos', async () => {
  const hash = await bcrypt.hash('ClaveDePrueba1', 4);
  const repo = { buscarPorUsuario: async (u) => (u === 'cocina_r1' ? { id: 1, restaurante_id: 1, usuario: u, password_hash: hash, rol: 'cocina' } : null) };
  const r = await new AuthService(repo).login('cocina_r1', 'ClaveDePrueba1');
  assert.equal(r.rol, 'cocina');
  assert.equal(r.restauranteId, 1);
  assert.ok(r.token.length > 50);
});

test('LOGIN: clave incorrecta o usuario inexistente responde 401 con el mismo mensaje', async () => {
  const hash = await bcrypt.hash('ClaveDePrueba1', 4);
  const repo = { buscarPorUsuario: async (u) => (u === 'cocina_r1' ? { id: 1, restaurante_id: 1, usuario: u, password_hash: hash, rol: 'cocina' } : null) };
  const servicio = new AuthService(repo);
  const mala = await servicio.login('cocina_r1', 'otra').catch((e) => e);
  const sinUsuario = await servicio.login('nadie', 'ClaveDePrueba1').catch((e) => e);
  assert.equal(mala.name, 'AuthError');
  assert.equal(mala.estado, 401);
  assert.equal(sinUsuario.message, mala.message);
  await assert.rejects(servicio.login('', ''), { name: 'ValidationError' });
});