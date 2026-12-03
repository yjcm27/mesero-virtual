// ===== Mesero Virtual: conexión con la API (backend) =====
// Aquí se traducen los nombres de campos: el frontend usa n, c, $, d, i, al, m, x
// y la API usa nombre, categoria, precio, descripcion, ingredientes, alergenos, modo, disponible.
const API = "http://localhost:3000/api";

// ===== Token de acceso (se guarda en sessionStorage: se borra al cerrar la pestaña) =====
const CLAVE_TOKEN = "mv_token";
const CLAVE_ROL = "mv_rol";
const CLAVE_REST = "mv_restaurante";

function guardarSesion({ token, rol, restauranteId }) {
  try {
    sessionStorage.setItem(CLAVE_TOKEN, token);
    sessionStorage.setItem(CLAVE_ROL, rol);
    if (restauranteId) sessionStorage.setItem(CLAVE_REST, String(restauranteId));
  } catch (e) {}
}
const leerToken = () => { try { return sessionStorage.getItem(CLAVE_TOKEN); } catch (e) { return null; } };
const leerRol = () => { try { return sessionStorage.getItem(CLAVE_ROL); } catch (e) { return null; } };
const leerRestauranteSesion = () => { try { return Number(sessionStorage.getItem(CLAVE_REST)) || null; } catch (e) { return null; } };
function cerrarSesionPersonal() {
  try { sessionStorage.removeItem(CLAVE_TOKEN); sessionStorage.removeItem(CLAVE_ROL); sessionStorage.removeItem(CLAVE_REST); } catch (e) {}
}

// Hace la petición, con el token si existe. Si falla lanza un Error con un mensaje claro.
async function pedir(ruta, opciones = {}) {
  const encabezados = { "Content-Type": "application/json" };
  const token = leerToken();
  if (token) encabezados.Authorization = "Bearer " + token;
  let res;
  try {
    res = await fetch(API + ruta, { ...opciones, headers: { ...encabezados, ...(opciones.headers || {}) } });
  } catch (e) {
    throw new Error("No se pudo conectar con el servidor. ¿Está encendido el backend?");
  }
  if (res.status === 204) return null; // eliminar responde sin contenido
  const datos = await res.json().catch(() => ({}));
  if (res.status === 401 && token) { cerrarSesionPersonal(); } // token vencido o inválido
  if (!res.ok) throw new Error(datos.error || "Error " + res.status);
  return datos;
}

// Inicio de sesión del personal: devuelve { token, rol, restauranteId }
async function iniciarSesionPersonal(usuario, password) {
  const r = await pedir("/auth/login", { method: "POST", body: JSON.stringify({ usuario, password }) });
  guardarSesion(r);
  return r;
}

// De la API al formato del frontend
const deApi = (p) => ({
  id: p.id, n: p.nombre, c: p.categoria, $: p.precio, d: p.descripcion,
  i: p.ingredientes, al: p.alergenos, m: p.modo,
  img: p.imagenUrl || null, x: p.disponible ? undefined : 1
});

// Del formato del frontend a la API (el formulario ya exigió la declaración de alérgenos)
const aApi = (p, restauranteId) => ({
  restauranteId, nombre: p.n, categoria: p.c, precio: p.$, descripcion: p.d,
  ingredientes: p.i, alergenos: p.al, sinAlergenos: p.al.length === 0,
  modo: p.m, imagenUrl: p.img || "", disponible: !p.x, declaracion: true
});

const listarRestaurantes = () => pedir("/restaurantes");
const listarProductos = async (rid) => (await pedir("/productos?restauranteId=" + rid)).map(deApi);
const crearProducto = async (rid, p) => deApi(await pedir("/productos", { method: "POST", body: JSON.stringify(aApi(p, rid)) }));
const actualizarProducto = async (rid, id, p) => deApi(await pedir("/productos/" + id, { method: "PUT", body: JSON.stringify(aApi(p, rid)) }));
const cambiarDisponibilidad = (id, disponible) => pedir("/productos/" + id + "/disponibilidad", { method: "PATCH", body: JSON.stringify({ disponible }) });
const eliminarProducto = (id) => pedir("/productos/" + id, { method: "DELETE" });


// Menú completo para la pantalla del cliente: restaurantes, cada uno con sus productos
async function cargarMenuCliente() {
  const restaurantes = await listarRestaurantes();
  return Promise.all(restaurantes.map(async (r) => ({
    id: r.id, n: r.nombre, c: r.categoria, loc: r.local,
    t: r.tiempoPrepMin, tm: `${r.tiempoPrepMin}–${r.tiempoPrepMin + 5} min`,
    P: await listarProductos(r.id)
  })));
}

// ===== Pedidos =====
const crearPedido = (pedido) => pedir("/pedidos", { method: "POST", body: JSON.stringify(pedido) });
const confirmarPago = (id, confirmado) => pedir("/pedidos/" + id + "/pago", { method: "PATCH", body: JSON.stringify({ confirmado }) });


// ===== Pedidos: Cocina y cambios de estado =====
const listarPedidosCocina = (rid) => pedir("/pedidos?restauranteId=" + rid + "&vista=cocina");
const marcarObservacionLeida = (id) => pedir("/pedidos/" + id + "/observacion-leida", { method: "PATCH" });
const cambiarEstado = (id, estado) => pedir("/pedidos/" + id + "/estado", { method: "PATCH", body: JSON.stringify({ estado }) });
const cancelarPedido = (id, _origen, motivo = "") => pedir("/pedidos/" + id + "/cancelar", { method: "PATCH", body: JSON.stringify({ motivo }) });
const obtenerPedido = (id) => pedir("/pedidos/" + id);

// ===== Mostrador y pantalla de pedidos listos =====
const listarPedidos = (rid, estado) => pedir("/pedidos?restauranteId=" + rid + (estado ? "&estado=" + encodeURIComponent(estado) : ""));

// Activación de la pantalla de pedidos listos: la clave se guarda en este navegador (LocalStorage)
const CLAVE_PANT = "mv_pantallas";
function leerPantallas() {
  try { return JSON.parse(localStorage.getItem(CLAVE_PANT)) || {}; } catch (e) { return {}; }
}
function guardarPantallas(p) {
  try { localStorage.setItem(CLAVE_PANT, JSON.stringify(p)); return true; } catch (e) { return false; }
}
// ===== Administrador =====
const actualizarConfigRestaurante = (id, tiempoPrepMin, capacidad) =>
  pedir("/restaurantes/" + id + "/config", { method: "PATCH", body: JSON.stringify({ tiempoPrepMin, capacidad }) });

// Sesión del cliente: el servidor asigna el número y entrega el token
async function abrirSesionCliente(mesa) {
  const r = await pedir("/sesiones", { method: "POST", body: JSON.stringify({ mesa }) });
  guardarSesion({ token: r.token, rol: "cliente" });
  return r; // { token, sesion, mesa }
}