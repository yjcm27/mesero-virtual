export class PedidoController {
  constructor(servicio) {
    this.servicio = servicio;
  }

  crear = async (req, res, next) => {
    try { res.status(201).json(await this.servicio.crear(req.body, req.auth)); } catch (e) { next(e); }
  };

  listar = async (req, res, next) => {
    try { res.json(await this.servicio.listar(req.query, req.auth)); } catch (e) { next(e); }
  };

  obtener = async (req, res, next) => {
    try { res.json(await this.servicio.obtenerAutorizado(req.params.id, req.auth)); } catch (e) { next(e); }
  };

  registrarPago = async (req, res, next) => {
    try { res.json(await this.servicio.registrarPago(req.params.id, req.body?.confirmado, req.auth)); } catch (e) { next(e); }
  };

  marcarObservacionLeida = async (req, res, next) => {
    try { res.json(await this.servicio.marcarObservacionLeida(req.params.id, req.auth)); } catch (e) { next(e); }
  };

  cambiarEstado = async (req, res, next) => {
    try { res.json(await this.servicio.cambiarEstado(req.params.id, req.body?.estado, req.auth)); } catch (e) { next(e); }
  };

  cancelar = async (req, res, next) => {
    try { res.json(await this.servicio.cancelar(req.params.id, req.body ?? {}, req.auth)); } catch (e) { next(e); }
  };

    listarListos = async (req, res, next) => {
    try { res.json(await this.servicio.listarListos(req.auth)); } catch (e) { next(e); }
  };
}