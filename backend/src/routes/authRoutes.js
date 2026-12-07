import { Router } from 'express';

export function crearRutasAuth(controller) {
  const router = Router();
  router.post('/login', controller.login);
  return router;
}