import bcrypt from 'bcryptjs';
import { ConflictError, ForbiddenError, ValidationError } from '../errors/AppError.js';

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
}