import { firmarToken } from '../middlewares/auth.js';
import { ValidationError } from '../errors/AppError.js';
import { validarId } from '../utils/validaciones.js';

// CAPA DE SERVICIO: reglas para abrir la sesión de un cliente (escaneo del QR).
export class SesionService {
  constructor(sesionRepo) {
    this.sesionRepo = sesionRepo;
  }

  async abrir(datos = {}) {
    const mesa = validarId(datos.mesa, 'mesa');
    if (mesa > 99) throw new ValidationError('La mesa debe estar entre 1 y 99.');

    const sesion = await this.sesionRepo.crear(mesa);

    // El rol y la sesión salen del servidor, no de lo que envíe el cliente.
    const token = firmarToken(
      { rol: 'cliente', sesion, mesa },
      process.env.JWT_EXPIRA_CLIENTE
    );
    return { token, sesion, mesa };
  }
}