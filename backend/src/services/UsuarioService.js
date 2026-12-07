import bcrypt from 'bcryptjs';
import { AuthError, ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../errors/AppError.js';
const ROLES_CREABLES = ['cocina', 'mostrador'];

// CAPA DE SERVICIO: reglas para crear y listar las cuentas del personal.
// El restaurante sale SIEMPRE del token del administrador, nunca del cuerpo de la petición.
export class UsuarioService {
  constructor(usuarioRepo) {
    this.usuarioRepo = usuarioRepo;
  }

  async crear(datos = {}, auth) {
    if (auth?.rol !== 'administrador') {
      throw new ForbiddenError('Solo el administrador puede crear cuentas.');
    }

    const usuario = String(datos.usuario ?? '').trim().toLowerCase();
    const password = datos.password;
    const rol = datos.rol;

    if (!/^[a-z0-9_]{4,30}$/.test(usuario)) {
      throw new ValidationError('El usuario debe tener entre 4 y 30 caracteres: letras minúsculas, números o guion bajo.');
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
      throw new ValidationError('La contraseña debe tener entre 8 y 72 caracteres.');
    }
    if (!ROLES_CREABLES.includes(rol)) {
      // Aunque se envíe "administrador", se rechaza: esos se siembran desde el servidor.
      throw new ForbiddenError('Solo se pueden crear cuentas de cocina o mostrador.');
    }
    if (await this.usuarioRepo.buscarPorUsuario(usuario)) {
      throw new ConflictError('Ya existe una cuenta con ese usuario.');
    }

    const hash = await bcrypt.hash(password, 10);
    const id = await this.usuarioRepo.crear(auth.restauranteId, usuario, hash, rol);
    return { id, usuario, rol, restauranteId: auth.restauranteId };
  }

  async listar(auth) {
    if (auth?.rol !== 'administrador') {
      throw new ForbiddenError('Solo el administrador puede ver las cuentas.');
    }
    return this.usuarioRepo.listarPorRestaurante(auth.restauranteId);
  }
    validarPassword(password) {
    if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
      throw new ValidationError('La contraseña debe tener entre 8 y 72 caracteres.');
    }
  }

  // El administrador cambia SU contraseña: debe conocer la actual.
  async cambiarPropia(datos = {}, auth) {
    if (auth?.rol !== 'administrador') {
      throw new ForbiddenError('Solo el administrador puede usar esta operación.');
    }
    this.validarPassword(datos.nueva);
    const yo = await this.usuarioRepo.buscarPorId(auth.usuarioId);
    const coincide = yo && typeof datos.actual === 'string' && await bcrypt.compare(datos.actual, yo.password_hash);
    if (!coincide) throw new AuthError('La contraseña actual no es correcta.');
    await this.usuarioRepo.cambiarPassword(yo.id, await bcrypt.hash(datos.nueva, 10));
    return { mensaje: 'Contraseña actualizada.' };
  }

  // El administrador cambia la contraseña de cocina o mostrador de SU restaurante.
  async cambiarDeOtro(id, datos = {}, auth) {
    if (auth?.rol !== 'administrador') {
      throw new ForbiddenError('Solo el administrador puede cambiar contraseñas.');
    }
    this.validarPassword(datos.nueva);
    const u = await this.usuarioRepo.buscarPorId(Number(id));
    if (!u) throw new NotFoundError('La cuenta no existe.');
    if (u.restaurante_id !== auth.restauranteId) {
      throw new ForbiddenError('Esa cuenta pertenece a otro restaurante.');
    }
    if (!ROLES_CREABLES.includes(u.rol)) {
      throw new ForbiddenError('Solo se puede cambiar la contraseña de cocina o mostrador.');
    }
    await this.usuarioRepo.cambiarPassword(u.id, await bcrypt.hash(datos.nueva, 10));
    return { mensaje: 'Contraseña actualizada.' };
  }
}