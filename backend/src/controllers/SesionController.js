// CAPA DE CONTROLADOR: recibe la petición HTTP, llama al servicio y arma la respuesta.
export class SesionController {
  constructor(sesionService) {
    this.sesionService = sesionService;
  }

  abrir = async (req, res, next) => {
    try {
      res.status(201).json(await this.sesionService.abrir(req.body ?? {}));
    } catch (error) {
      next(error);
    }
  };
}