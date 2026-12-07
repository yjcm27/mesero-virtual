// CAPA DE CONTROLADOR: recibe la petición HTTP, llama al servicio y arma la respuesta.
export class UsuarioController {
  constructor(servicio) {
    this.servicio = servicio;
  }

  crear = async (req, res, next) => {
    try { res.status(201).json(await this.servicio.crear(req.body ?? {}, req.auth)); } catch (e) { next(e); }
  };

  listar = async (req, res, next) => {
    try { res.json(await this.servicio.listar(req.auth)); } catch (e) { next(e); }
  };

  cambiarPropia = async (req, res, next) => {
    try { res.json(await this.servicio.cambiarPropia(req.body ?? {}, req.auth)); } catch (e) { next(e); }
  };

  cambiarDeOtro = async (req, res, next) => {
    try { res.json(await this.servicio.cambiarDeOtro(req.params.id, req.body ?? {}, req.auth)); } catch (e) { next(e); }
  };
}