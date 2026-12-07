import bcrypt from 'bcryptjs';
import { firmarToken } from '../middlewares/auth.js';
import { AuthError, ValidationError } from '../errors/AppError.js';

// CAPA DE SERVICIO: reglas del inicio de sesión del personal.
export class AuthService {
  constructor(usuarioRepo) {
    this.usuarioRepo = usuarioRepo;
  }

  async login(usuario, password) {
    if (typeof usuario !== 'string' || typeof password !== 'string' || !usuario || !password) {
      throw new ValidationError('Debes enviar usuario y contraseña.');
    }

    const u = await this.usuarioRepo.buscarPorUsuario(usuario);
    const coincide = u ? await bcrypt.compare(password, u.password_hash) : false;

    // Mismo mensaje si el usuario no existe o la clave falla: no se revela cuál fue.
    if (!coincide) throw new AuthError('Usuario o contraseña incorrectos.');

    const token = firmarToken(
      { rol: u.rol, restauranteId: u.restaurante_id, usuarioId: u.id },
      process.env.JWT_EXPIRA_PERSONAL
    );
    return { token, rol: u.rol, restauranteId: u.restaurante_id };
  }
}