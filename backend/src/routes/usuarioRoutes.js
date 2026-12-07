import { Router } from 'express';
import { autenticar, exigirRol } from '../middlewares/auth.js';

// Rutas de cuentas del personal. Todas exigen token de administrador.
export function crearRutasUsuario(controlador) {
  const router = Router();
  router.use(autenticar, exigirRol('administrador'));

  router.get('/', controlador.listar);
  router.post('/', controlador.crear);
  router.patch('/yo/password', controlador.cambiarPropia);      // antes de /:id, para que "yo" no se tome como id
  router.patch('/:id/password', controlador.cambiarDeOtro);
  return router;
}