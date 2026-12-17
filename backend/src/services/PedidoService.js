import { ESTADOS, ItemPedido, Pedido } from '../models/Pedido.js';
import { BusinessRuleError, ForbiddenError, NotFoundError, ValidationError } from '../errors/AppError.js';
import { tieneSimbolosPeligrosos, validarId } from '../utils/validaciones.js';

// CAPA DE SERVICIO de pedidos: coordina productos, restaurantes y el modelo Pedido.
export class PedidoService {
  constructor(pedidoRepo, productoRepo, restauranteRepo) {
    this.pedidoRepo = pedidoRepo;
    this.productoRepo = productoRepo;
    this.restauranteRepo = restauranteRepo;
  }

  // El personal solo puede tocar pedidos de su propio restaurante.
  verificarRestaurante(pedido, auth) {
    if (Number(pedido.restauranteId) !== Number(auth.restauranteId)) {
      throw new ForbiddenError('Ese pedido pertenece a otro restaurante.');
    }
  }

  // Cliente: solo sus pedidos (misma sesión). Personal: solo los de su restaurante.
  verificarAcceso(pedido, auth) {
    if (auth.rol === 'cliente') {
      if (Number(pedido.sesion) !== Number(auth.sesion)) {
        throw new ForbiddenError('Ese pedido pertenece a otra sesión.');
      }
    } else {
      this.verificarRestaurante(pedido, auth);
    }
  }

  // Crea un pedido nuevo en estado "Enviando". El TOTAL lo calcula el servidor con los precios
  // guardados en la base de datos; nunca se confía en los precios que envía el cliente.
  // La sesión y la mesa salen del token del cliente, no del cuerpo de la petición.
  async crear(datos = {}, auth) {
    const restauranteId = validarId(datos.restauranteId, 'restauranteId');
    const sesion = auth.sesion;
    const mesa = auth.mesa;

    if (!(await this.restauranteRepo.buscarPorId(restauranteId))) {
      throw new NotFoundError('El restaurante no existe.');
    }
    if (!Array.isArray(datos.items) || datos.items.length < 1 || datos.items.length > 20) {
      throw new ValidationError('El pedido debe tener entre 1 y 20 productos.');
    }

    const items = [];
    for (const entrada of datos.items) {
      items.push(await this.construirItem(entrada, restauranteId));
    }
    return this.pedidoRepo.crearConItems(new Pedido({ sesion, mesa, restauranteId, items }));
  }

  // Valida un renglón del pedido contra el producto real de la base de datos
  async construirItem(entrada = {}, restauranteId) {
    const productoId = validarId(entrada.productoId, 'productoId');
    const cantidad = Number(entrada.cantidad);
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 10) {
      throw new ValidationError('La cantidad debe ser un número entero entre 1 y 10.');
    }
    const quitar = Array.isArray(entrada.quitar) ? entrada.quitar.map(String) : [];
    const observacion = String(entrada.observacion ?? '').trim();
    if (observacion.length > 140) throw new ValidationError('La observación no puede superar 140 caracteres.');
    if (tieneSimbolosPeligrosos(observacion + quitar.join(''))) {
      throw new ValidationError('No se permiten los símbolos < y > en las observaciones.');
    }

    const producto = await this.productoRepo.buscarPorId(productoId);
    if (!producto || producto.restauranteId !== restauranteId) {
      throw new NotFoundError(`El producto ${productoId} no existe en este restaurante.`);
    }
    if (!producto.disponible) {
      throw new BusinessRuleError(`«${producto.nombre}» está agotado.`);
    }

    // Regla según el modo de personalización que eligió el restaurante
    if (producto.modo === 'n' && (quitar.length > 0 || observacion !== '')) {
      throw new BusinessRuleError(`«${producto.nombre}» no admite personalización.`);
    }
    if (producto.modo === 'o' && quitar.length > 0) {
      throw new BusinessRuleError(`«${producto.nombre}» no permite quitar ingredientes; usa las observaciones.`);
    }
    if (quitar.some((ingrediente) => !producto.ingredientes.includes(ingrediente))) {
      throw new ValidationError('Solo se pueden quitar ingredientes que pertenecen al producto.');
    }

    return new ItemPedido({ productoId, nombre: producto.nombre, precioUnitario: producto.precio, cantidad, quitar, observacion });
  }

  async obtener(id) {
    const pedido = await this.pedidoRepo.buscarPorId(validarId(id));
    if (!pedido) throw new NotFoundError('El pedido no existe.');
    return pedido;
  }

  // Busca el pedido y comprueba que quien pregunta tiene acceso a él.
  async obtenerAutorizado(id, auth) {
    const pedido = await this.obtener(id);
    this.verificarAcceso(pedido, auth);
    return pedido;
  }

  // vista = "cocina": solo los pedidos ya pagados, en orden de llegada.
  // Los filtros de sesión y restaurante salen del token, no de la URL.
  async listar({ estado, vista } = {}, auth) {
    const filtros = {};
    if (auth.rol === 'cliente') filtros.sesion = auth.sesion;
    else filtros.restauranteId = auth.restauranteId;
    if (estado) filtros.estado = estado;
    if (vista === 'cocina') filtros.estados = [ESTADOS.EN_ESPERA, ESTADOS.EN_PREPARACION, ESTADOS.LISTO];
    return this.pedidoRepo.listar(filtros);
  }

  // Cada operación: 1) busca el pedido, 2) el MODELO valida y cambia el estado, 3) se guarda.
  async registrarPago(id, confirmado, auth) {
    const pedido = await this.obtenerAutorizado(id, auth);
    if (confirmado === true) pedido.confirmarPago();
    else if (confirmado === false) pedido.marcarPagoNoConfirmado();
    else throw new ValidationError('El campo "confirmado" debe ser true o false.');
    return this.guardar(pedido);
  }

  async marcarObservacionLeida(id, auth) {
    const pedido = await this.obtener(id);
    this.verificarRestaurante(pedido, auth);
    pedido.marcarObservacionLeida();
    return this.guardar(pedido);
  }

  async cambiarEstado(id, estado, auth) {
    const estadosValidos = [ESTADOS.EN_PREPARACION, ESTADOS.LISTO, ESTADOS.ENTREGADO];
    if (!estadosValidos.includes(estado)) {
      throw new ValidationError('El estado debe ser «En preparación», «Listo» o «Entregado».');
    }

    // Qué estados puede poner cada rol
    const permitidos = {
      cocina: [ESTADOS.EN_PREPARACION, ESTADOS.LISTO],
      mostrador: [ESTADOS.ENTREGADO],
      administrador: estadosValidos
    };
    if (!permitidos[auth.rol]?.includes(estado)) {
      throw new ForbiddenError('Tu rol no puede cambiar el pedido a ese estado.');
    }

    const pedido = await this.obtener(id);
    this.verificarRestaurante(pedido, auth);
    if (estado === ESTADOS.EN_PREPARACION) pedido.iniciarProduccion();
    else if (estado === ESTADOS.LISTO) pedido.marcarListo();
    else pedido.entregar();
    return this.guardar(pedido);
  }

  async cancelar(id, { motivo } = {}, auth) {
    if (auth.rol !== 'cliente' && auth.rol !== 'administrador') {
      throw new ForbiddenError('Tu rol no puede cancelar pedidos.');
    }
    const pedido = await this.obtenerAutorizado(id, auth);
    // El origen lo decide el rol del token; lo que envíe el cuerpo se ignora.
    const origen = auth.rol === 'cliente' ? 'cliente' : 'administrador';
    pedido.cancelar(origen, motivo);
    return this.guardar(pedido);
  }

    // Pantalla de pedidos listos: solo número y hora, sin precios ni datos del cliente.
  async listarListos(auth) {
    const listos = await this.pedidoRepo.listar({ restauranteId: auth.restauranteId, estado: ESTADOS.LISTO });
    return listos
      .sort((a, b) => a.listoEn - b.listoEn)
      .map((p) => ({ id: p.id, numero: p.numero, listoEn: p.listoEn }));
  }

  async guardar(pedido) {
    await this.pedidoRepo.guardar(pedido);
    return pedido;
  }
}