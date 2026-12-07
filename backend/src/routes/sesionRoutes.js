import { Router } from 'express';

export function crearRutasSesion(controlador) {
  const router = Router();
  router.post('/', controlador.abrir);   // público: así el cliente obtiene su token al escanear el QR
  return router;
}