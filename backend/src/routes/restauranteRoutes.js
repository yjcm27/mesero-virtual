import { Router } from 'express';
import { autenticar, exigirRol, mismoRestaurante } from '../middlewares/auth.js';

export function crearRutasRestaurante(controlador) {
  const router = Router();
  router.get('/', controlador.listar);        // público: el cliente necesita ver los restaurantes
  router.get('/:id', controlador.obtener);    // público
  router.patch(
    '/:id/config',
    autenticar,
    exigirRol('administrador'),
    mismoRestaurante((req) => req.params.id),
    controlador.actualizarConfig
  );
  return router;
}