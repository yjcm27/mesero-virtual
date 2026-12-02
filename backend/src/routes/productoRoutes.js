import { Router } from 'express';
import { autenticar, exigirRol } from '../middlewares/auth.js';

// Rutas del módulo de Productos (CRUD): URL + método HTTP → método del controlador
export function crearRutasProducto(controlador) {
  const router = Router();
  const soloAdmin = [autenticar, exigirRol('administrador')];

  router.get('/', controlador.listar);                                    // público: el cliente ve el menú
  router.get('/:id', controlador.obtener);                                // público
  router.post('/', ...soloAdmin, controlador.crear);
  router.put('/:id', ...soloAdmin, controlador.actualizar);
  router.patch('/:id/disponibilidad', ...soloAdmin, controlador.cambiarDisponibilidad);
  router.delete('/:id', ...soloAdmin, controlador.eliminar);
  return router;
}