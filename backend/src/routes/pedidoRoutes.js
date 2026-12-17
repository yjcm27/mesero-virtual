import { Router } from 'express';
import { autenticar, exigirRol } from '../middlewares/auth.js';

// Rutas del módulo de Pedidos. Todas exigen token; el rol sale del token.
export function crearRutasPedido(controlador) {
  const router = Router();
  router.use(autenticar);

  router.post('/', exigirRol('cliente'), controlador.crear);                                          // crear pedido (estado "Enviando")
  router.get('/', exigirRol('cliente', 'cocina', 'mostrador', 'administrador'), controlador.listar);  // listar (vista=cocina para Cocina)
  router.get('/:id', exigirRol('cliente', 'cocina', 'mostrador', 'administrador'), controlador.obtener);
    router.get('/listos', exigirRol('pantalla', 'mostrador', 'administrador'), controlador.listarListos);
  router.patch('/:id/pago', exigirRol('cliente'), controlador.registrarPago);                         // pago confirmado o no (simulado)
  router.patch('/:id/observacion-leida', exigirRol('cocina', 'administrador'), controlador.marcarObservacionLeida);
  router.patch('/:id/estado', exigirRol('cocina', 'mostrador', 'administrador'), controlador.cambiarEstado);
  router.patch('/:id/cancelar', exigirRol('cliente', 'administrador'), controlador.cancelar);
  return router;
}