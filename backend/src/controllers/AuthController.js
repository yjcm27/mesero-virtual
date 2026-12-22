// CAPA DE CONTROLADOR: recibe la petición HTTP, llama al servicio y arma la respuesta.
export class AuthController {
  constructor(authService) {
    this.authService = authService;
  }

  login = async (req, res, next) => {
    try {
      const { usuario, password } = req.body ?? {};
      const resultado = await this.authService.login(usuario, password);
      res.json(resultado);
    } catch (error) {
      next(error);
    }
  };
    pantalla = (req, res, next) => {
    try { res.json(this.authService.emitirTokenPantalla(req.auth)); } catch (error) { next(error); }
  };
}