import { Router } from 'express';
import { autenticar, exigirRol } from '../middlewares/auth.js';

export function crearRutasAuth(controller) {
  const router = Router();
  router.post('/login', controller.login);
  // Solo el personal autenticado puede emitir el token de la pantalla de listos
  router.post('/pantalla', autenticar, exigirRol('mostrador', 'administrador'), controller.pantalla);
  return router;
}