// ===== Mesero Virtual: panel del Administrador =====
// Tres secciones: Ventas (día, mes y año), Pedidos (activos, completados y cancelados con motivo) y Configuración (tiempos y capacidad).
// Los datos vienen de la API (api.js). El menú se gestiona en gestion.html. Cocina y Mostrador tienen sus propias pantallas.
// Guarda: solo administrador con sesión iniciada
if (!leerToken() || leerRol() !== "administrador") {
  location.href = "login.html";
}

const $ = (s) => document.querySelector(s);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const M = (n) => "$" + Math.round(n).toLocaleString("es-CO");

const SECCIONES = { ventas: "Ventas", pedidos: "Pedidos", config: "Configuración", usuarios: "Usuarios" };
const VENDIDOS = ["En espera", "En preparación", "Listo", "Entregado"];                       // pedidos con el pago confirmado
const ACTIVOS = ["Enviando", "Pago no confirmado", "En espera", "En preparación", "Listo"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MOTIVOS = ["Se agotó un ingrediente", "Error en el pedido", "La cocina está saturada", "Pedido duplicado"];
const LISTAS = { activos: "Activos", completados: "Completados", cancelados: "Cancelados" };


let R = [];                 // restaurantes (vienen de la API)
let PED = [];               // pedidos del restaurante actual (se refrescan desde la API)
let rid = null;             // restaurante de esta sesión (más adelante vendrá del login)
let seccion = "ventas";     // sección que se está viendo
let periodo = "dia";        // dia, mes o año
let ref = new Date();       // fecha de referencia del periodo
let filtro = "activos";     // lista de pedidos que se está viendo
let pendiente = null;       // id del pedido que se va a cancelar
let ultimo = "";

// Aviso temporal
let tt;
function toast(m, mal) {
    const e = $("#toast");
    e.textContent = m;
    e.className = "on" + (mal ? " bad" : "");
    clearTimeout(tt);
    tt = setTimeout(() => (e.className = ""), 3000);
}

const restaurante = () => R.find((r) => r.id === rid);
const pedidos = () => PED;

// Traduce un pedido de la API al formato de este panel.
// ⚠ Los nombres de la derecha son suposiciones: si tu API los llama distinto, solo hay que ajustar esta función.
const dePedido = (p) => ({
    id: p.id, rid: p.restauranteId, no: p.numero, st: p.estado, total: p.total,
    mesa: p.mesa, sesion: p.sesion, t0: p.pagadoEn || 0,
    motivo: p.motivoCancelacion || p.motivo || "", tEntrega: p.entregadoEn || 0,
    items: (p.items || []).map((l) => ({
        q: l.cantidad, p: { n: l.nombre || l.productoNombre || "Producto" },
        rm: l.quitar || [], obs: l.observacion || ""
    }))
});

async function cargarPedidosAdmin() {
    try { PED = (await listarPedidos(rid)).map(dePedido); }
    catch (e) {
        if (!leerToken()) { location.href = "login.html"; return; }   // el token venció o fue rechazado
        /* sin conexión: se conserva lo último y se reintenta */
    }
}

// ---------- VENTAS ----------
// Una venta es un pedido con el pago confirmado y que no fue cancelado
const ventas = () => pedidos().filter((o) => VENDIDOS.includes(o.st) && o.t0 > 0);

// Inicio y fin (en milisegundos) del periodo elegido
function limites() {
    const a = ref.getFullYear(), m = ref.getMonth(), d = ref.getDate();
    if (periodo === "dia") return [new Date(a, m, d).getTime(), new Date(a, m, d + 1).getTime()];
    if (periodo === "mes") return [new Date(a, m, 1).getTime(), new Date(a, m + 1, 1).getTime()];
    return [new Date(a, 0, 1).getTime(), new Date(a + 1, 0, 1).getTime()];
}

function titulo() {
    if (periodo === "dia") return ref.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    if (periodo === "mes") return MESES[ref.getMonth()] + " de " + ref.getFullYear();
    return "Año " + ref.getFullYear();
}

function mover(d) {
    if (periodo === "dia") ref = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + d);
    else if (periodo === "mes") ref = new Date(ref.getFullYear(), ref.getMonth() + d, 1);
    else ref = new Date(ref.getFullYear() + d, 0, 1);
    if (limites()[0] > Date.now()) {            // no se puede ir al futuro
        ref = new Date();
        toast("No hay ventas en el futuro.", true);
    }
    ultimo = "";
    refrescar();
}

// Las barras del gráfico: horas del día, días del mes o meses del año
function barras(lista) {
    let n, etq, pos;
    if (periodo === "dia") { n = 24; etq = (i) => (i % 3 === 0 ? i + "h" : ""); pos = (t) => new Date(t).getHours(); }
    else if (periodo === "mes") { n = new Date(ref.getFullYear(), ref.getMonth() + 1, 0).getDate(); etq = (i) => ((i + 1) % 5 === 0 || i === 0 ? i + 1 : ""); pos = (t) => new Date(t).getDate() - 1; }
    else { n = 12; etq = (i) => MESES[i].slice(0, 3); pos = (t) => new Date(t).getMonth(); }
    const totales = Array(n).fill(0);
    lista.forEach((o) => { totales[pos(o.t0)] += o.total; });
    const max = Math.max(...totales, 1);
    return `<div class="barras">${totales.map((v) => `<div class="barra" title="${M(v)}"><i style="height:${(v / max) * 100}%;${v ? "" : "opacity:.25"}"></i></div>`).join("")}</div>
        <div class="etiquetas">${totales.map((v, i) => `<span>${etq(i)}</span>`).join("")}</div>`;
}

function vistaVentas() {
    const [ini, fin] = limites();
    const enPeriodo = (o) => o.t0 >= ini && o.t0 < fin;
    const lista = ventas().filter(enPeriodo);
    const total = lista.reduce((s, o) => s + o.total, 0);
    const cancelados = pedidos().filter((o) => o.st === "Cancelado" && o.t0 > 0 && enPeriodo(o));
    const reembolsos = cancelados.reduce((s, o) => s + o.total, 0);
    const porProducto = {};
    lista.forEach((o) => o.items.forEach((l) => { porProducto[l.p.n] = (porProducto[l.p.n] || 0) + l.q; }));
    const top = Object.entries(porProducto).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const futuro = fin > Date.now();
    const botones = [["dia", "Día"], ["mes", "Mes"], ["año", "Año"]].map(([p, t]) => `<button class="chip ${p === periodo ? "on" : ""}" data-accion="periodo" data-valor="${p}">${t}</button>`).join("");
    return `<div class="chips">${botones}</div>
        <div class="navegador"><button class="btn alt" data-accion="atras" aria-label="Anterior">◀</button><b>${titulo()}</b>
        <button class="btn alt" data-accion="adelante" aria-label="Siguiente" ${futuro ? "disabled" : ""}>▶</button><button class="btn alt" data-accion="hoy">Hoy</button></div>
        <div class="kpis">
            <div class="kpi"><div class="mut">Ventas</div><div class="valor">${M(total)}</div></div>
            <div class="kpi"><div class="mut">Pedidos</div><div class="valor">${lista.length}</div></div>
            <div class="kpi"><div class="mut">Ticket promedio</div><div class="valor">${lista.length ? M(total / lista.length) : "—"}</div></div>
            <div class="kpi"><div class="mut">Cancelados pagados</div><div class="valor">${cancelados.length}</div><div class="mut">Reembolso pendiente: ${M(reembolsos)}</div></div>
        </div>
        <div class="card"><b>Ventas por ${periodo === "dia" ? "hora" : periodo === "mes" ? "día" : "mes"}</b>${lista.length ? barras(lista) : `<p class="mut">No hay ventas en este periodo.</p>`}</div>
        <div class="card top5"><b>Productos más vendidos</b>${top.length ? top.map(([n, q]) => `<div class="fila"><span class="nombre">${esc(n)}</span><span class="tira"><i style="width:${(q / top[0][1]) * 100}%"></i></span><b>${q}</b></div>`).join("") : `<p class="mut">Sin datos en este periodo.</p>`}</div>
        <p class="mut">Una venta es un pedido con el pago confirmado y no cancelado, contado en el momento del pago.</p>`;
}

// ---------- PEDIDOS ----------
function deLista(f) {
    const todos = pedidos();
    if (f === "activos") return todos.filter((o) => ACTIVOS.includes(o.st)).sort((a, b) => a.id - b.id);
    if (f === "completados") return todos.filter((o) => o.st === "Entregado").sort((a, b) => (b.tEntrega || 0) - (a.tEntrega || 0)).slice(0, 30);
    return todos.filter((o) => o.st === "Cancelado").sort((a, b) => b.id - a.id).slice(0, 30);
}

function tarjeta(o) {
    const lineas = o.items.map((l) => `<div class="it"><b class="price">${l.q}×</b> ${esc(l.p.n)}` + (l.rm || []).map((i) => `<div class="sin">SIN ${esc(i).toUpperCase()}</div>`).join("") + (l.obs ? `<div class="mut">Obs.: ${esc(l.obs)}</div>` : "") + `</div>`).join("");
    const color = o.st === "Cancelado" ? "red" : o.st === "Entregado" ? "mut" : o.st === "Listo" ? "ok" : "acc";
    let pie = "";
    if (o.st === "Cancelado") {
        const quien = o.motivo ? "el Administrador" : "el cliente";
        pie = `<div class="note" style="border-color:var(--red)">Cancelado por ${quien}${o.motivo ? ". Motivo: " + esc(o.motivo) : ""}.<br>${o.t0 > 0 ? "<b>Reembolso pendiente: " + M(o.total) + "</b>" : "No hubo cobro."}</div>`;
    } else if (ACTIVOS.includes(o.st)) {
        pie = `<div class="botones"><button class="btn red" data-accion="cancelar" data-id="${o.id}">✖ Cancelar pedido</button></div>`;
    }
    return `<div class="card"><div class="row sp"><h3>#${esc(o.no)}</h3><span class="estado" style="color:var(--${color})">${esc(o.st)}</span></div>
        <div class="mut">Mesa ${o.mesa} · Sesión #${o.sesion} · <b style="color:var(--tx)">${M(o.total)}</b></div>
        <div style="margin-top:6px">${lineas}</div>${pie}</div>`;
}

function vistaPedidos() {
    const chips = Object.keys(LISTAS).map((f) => `<button class="chip ${f === filtro ? "on" : ""}" data-accion="filtro" data-valor="${f}">${LISTAS[f]} (${deLista(f).length})</button>`).join("");
    const l = deLista(filtro);
    return `<div class="chips">${chips}</div>` + (l.length ? l.map(tarjeta).join("") : `<div class="card" style="text-align:center"><div style="font-size:40px">🧾</div><p class="mut">No hay pedidos en «${LISTAS[filtro]}».</p></div>`);
}

// ---------- CANCELAR CON MOTIVO ----------
function pedirCancelar(id) {
    const o = PED.find((x) => x.id === id);
    if (!o || !ACTIVOS.includes(o.st)) {
        toast("Este pedido ya no se puede cancelar.", true);
        return;
    }
    pendiente = id;
    $("#modal-info").textContent = `Pedido #${o.no} · ${M(o.total)} · estado actual: ${o.st}`;
    const aviso = $("#modal-aviso");
    aviso.classList.toggle("hide", !["En preparación", "Listo"].includes(o.st));
    aviso.textContent = o.st === "Listo" ? "El pedido ya está listo en el mostrador." : "Cocina ya inició la producción de este pedido.";
    $("#motivos").innerHTML = MOTIVOS.map((m) => `<button type="button" class="chip" data-motivo="${esc(m)}">${esc(m)}</button>`).join("");
    $("#motivo").value = "";
    $("#cuenta").textContent = "0/120";
    limpiarError();
    $("#modal").classList.remove("hide");
    $("#motivo").focus();
}

function limpiarError() {
    $("#er-motivo").textContent = "";
    $("#motivo").classList.remove("bad");
}

async function confirmarCancelar() {
    limpiarError();
    const motivo = $("#motivo").value.trim().replace(/\s+/g, " ");
    let error = "";
    if (motivo.length < 5) error = "Escribe el motivo (mínimo 5 caracteres) para poder cancelar.";
    else if (motivo.length > 120) error = "El motivo no puede pasar de 120 caracteres.";
    else if (/[<>]/.test(motivo)) error = "No uses los símbolos < o >.";
    if (error) {
        const caja = $("#er-motivo");
        caja.textContent = error;
        caja.classList.remove("shake");
        void caja.offsetWidth;
        caja.classList.add("shake");
        $("#motivo").classList.add("bad");
        $("#motivo").focus();
        return;
    }
    const o = PED.find((x) => x.id === pendiente), btn = $("#confirmar");
    btn.disabled = true;
    try {
        if (!o || !ACTIVOS.includes(o.st)) toast("Este pedido ya no se puede cancelar.", true);
        else {
            await cancelarPedido(o.id, null, motivo);
            toast(`Pedido #${o.no} cancelado. Se avisó al cliente.`);
        }
    } catch (e) {
        toast(e.message, true);
    } finally {
        btn.disabled = false;
    }
    cerrarModal();
    ultimo = "";
    refrescar();
}

function cerrarModal() {
    pendiente = null;
    $("#modal").classList.add("hide");
}

// ---------- CONFIGURACIÓN ----------
const tiempoDe = (t, cap, delante) => t + Math.floor(delante / cap) * 4;

function vistaConfig() {
    const r = restaurante();
    return `<div class="card campo">
            <b>Tiempos de cocina de ${esc(r.n)}</b>
            <p class="mut">El cliente ve un tiempo estimado que se calcula con estos valores y con los pedidos que están por delante.</p>
            <label for="c-t">Tiempo de preparación (minutos)</label>
            <input id="c-t" type="number" min="1" max="120" step="1" value="${r.t}">
            <div class="err" id="er-t" role="alert"></div>
            <label for="c-cap">Capacidad de cocina (pedidos que prepara a la vez)</label>
            <input id="c-cap" type="number" min="1" max="10" step="1" value="${r.cap || 1}">
            <div class="err" id="er-cap" role="alert"></div>
            <div class="note" id="vista-previa" style="margin-top:12px"></div>
            <div class="botones"><button class="btn" data-accion="guardar">Guardar tiempos</button></div>
        </div>`;
}

// Muestra qué tiempo vería un cliente con los valores escritos
function vistaPrevia() {
    const t = Number($("#c-t").value), cap = Number($("#c-cap").value);
    const caja = $("#vista-previa");
    if (!Number.isInteger(t) || !Number.isInteger(cap) || t < 1 || cap < 1) {
        caja.textContent = "Escribe valores válidos para ver el tiempo estimado.";
        return;
    }
    const f = (d) => { const a = tiempoDe(t, cap, d); return `${a}–${a + 4} min`; };
    caja.innerHTML = `<b>Así lo verá el cliente:</b> sin pedidos por delante ${f(0)} · con 3 por delante ${f(3)} · con 8 por delante ${f(8)}`;
}

async function guardarConfig() {
    ["t", "cap"].forEach((c) => { $("#er-" + c).textContent = ""; $("#c-" + c).classList.remove("bad"); });
    const t = Number($("#c-t").value), cap = Number($("#c-cap").value);
    const errores = {};
    if ($("#c-t").value === "" || !Number.isInteger(t) || t < 1 || t > 120) errores.t = "Escribe un número entero de minutos entre 1 y 120.";
    if ($("#c-cap").value === "" || !Number.isInteger(cap) || cap < 1 || cap > 10) errores.cap = "La capacidad debe ser un número entero entre 1 y 10.";
    const claves = Object.keys(errores);
    if (claves.length) {
        claves.forEach((c) => { $("#er-" + c).textContent = errores[c]; $("#c-" + c).classList.add("bad"); });
        $("#c-" + claves[0]).focus();
        toast("Revisa los campos marcados en rojo.", true);
        return;
    }
    try {
        await actualizarConfigRestaurante(rid, t, cap);
        const r = restaurante();
        r.t = t;
        r.cap = cap;
        toast("Tiempos guardados ✓");
    } catch (e) {
        toast(e.message, true);
    }
}

// ---------- USUARIOS ----------
let CUENTAS = [];

async function cargarCuentas() {
    try { CUENTAS = await pedir("/usuarios"); }
    catch (e) { if (!leerToken()) { location.href = "login.html"; return; } toast(e.message, true); }
}

function vistaUsuarios() {
    const filas = CUENTAS.map((u) => `<div class="row sp" style="padding:8px 0;border-top:1px solid var(--line)">
        <span><b>${esc(u.usuario)}</b> <span class="mut">· ${esc(u.rol)}</span></span>
        ${u.rol === "administrador" ? "" : `<button class="btn alt" data-accion="clave-otro" data-id="${u.id}" data-usuario="${esc(u.usuario)}">Cambiar contraseña</button>`}
    </div>`).join("");
    return `<div class="card campo">
            <b>Cuentas de ${esc(restaurante().n)}</b>${filas}
        </div>
        <div class="card campo">
            <b>Nueva cuenta</b>
            <label for="u-usuario">Usuario (minúsculas, números o guion bajo)</label>
            <input id="u-usuario" type="text" autocomplete="off">
            <label for="u-clave">Contraseña (mínimo 8 caracteres)</label>
            <input id="u-clave" type="password" autocomplete="new-password">
            <label for="u-rol">Rol</label>
            <select id="u-rol"><option value="cocina">Cocina</option><option value="mostrador">Mostrador</option></select>
            <div class="err" id="er-u" role="alert"></div>
            <div class="botones"><button class="btn" data-accion="crear-cuenta">Crear cuenta</button></div>
        </div>
        <div class="card campo">
            <b>Cambiar mi contraseña</b>
            <label for="p-actual">Contraseña actual</label>
            <input id="p-actual" type="password" autocomplete="current-password">
            <label for="p-nueva">Contraseña nueva (mínimo 8 caracteres)</label>
            <input id="p-nueva" type="password" autocomplete="new-password">
            <div class="err" id="er-p" role="alert"></div>
            <div class="botones"><button class="btn" data-accion="clave-propia">Cambiar mi contraseña</button></div>
        </div>`;
}

async function crearCuenta() {
    const er = $("#er-u");
    er.textContent = "";
    try {
        await pedir("/usuarios", { method: "POST", body: JSON.stringify({
            usuario: $("#u-usuario").value.trim(), password: $("#u-clave").value, rol: $("#u-rol").value }) });
        toast("Cuenta creada ✓");
        await cargarCuentas();
        ultimo = ""; refrescar();
    } catch (e) { er.textContent = e.message; }
}

async function cambiarPropia() {
    const er = $("#er-p");
    er.textContent = "";
    try {
        await pedir("/usuarios/yo/password", { method: "PATCH", body: JSON.stringify({
            actual: $("#p-actual").value, nueva: $("#p-nueva").value }) });
        $("#p-actual").value = ""; $("#p-nueva").value = "";
        toast("Tu contraseña fue actualizada ✓");
    } catch (e) { er.textContent = e.message; }
}

let claveId = null, claveNombre = "";

function cambiarDeOtro(id, nombre) {
    claveId = id;
    claveNombre = nombre;
    $("#clave-info").textContent = "Cuenta: " + nombre;
    $("#clave-nueva").value = "";
    $("#er-clave").textContent = "";
    $("#modal-clave").classList.remove("hide");
    $("#clave-nueva").focus();
}

function cerrarModalClave() {
    claveId = null;
    $("#modal-clave").classList.add("hide");
}

async function guardarClaveOtro() {
    const er = $("#er-clave"), btn = $("#clave-guardar");
    er.textContent = "";
    btn.disabled = true;
    try {
        await pedir("/usuarios/" + claveId + "/password", { method: "PATCH", body: JSON.stringify({ nueva: $("#clave-nueva").value }) });
        toast(`Contraseña de ${claveNombre} actualizada ✓`);
        cerrarModalClave();
    } catch (e) {
        er.textContent = e.message;
    } finally {
        btn.disabled = false;
    }
}

// ---------- PINTAR ----------
function pintar() {
    $("#secciones").innerHTML = Object.keys(SECCIONES).map((s) => `<button class="chip ${s === seccion ? "on" : ""}" data-accion="seccion" data-valor="${s}">${SECCIONES[s]}</button>`).join("");
      $("#contenido").innerHTML = seccion === "ventas" ? vistaVentas() : seccion === "pedidos" ? vistaPedidos() : seccion === "usuarios" ? vistaUsuarios() : vistaConfig();
    if (seccion === "config") vistaPrevia();
}

async function refrescar() {
    if (rid == null) return;
       if (seccion === "usuarios" && ultimo === "") await cargarCuentas();
    else if (seccion !== "config" && seccion !== "usuarios") await cargarPedidosAdmin();
    const firma = (seccion === "config" || seccion === "usuarios") ? seccion + rid + CUENTAS.length : JSON.stringify(pedidos()) + seccion + periodo + ref.getTime() + filtro + rid;
    if (firma !== ultimo) {
        ultimo = firma;
        pintar();
    }
}

// ---------- EVENTOS ----------
$("#contenido").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-accion]");
    if (!b || b.disabled) return;
    const a = b.dataset.accion, v = b.dataset.valor;
    if (a === "periodo") { periodo = v; ref = new Date(); ultimo = ""; refrescar(); }
    else if (a === "atras") mover(-1);
    else if (a === "adelante") mover(1);
    else if (a === "hoy") { ref = new Date(); ultimo = ""; refrescar(); }
    else if (a === "filtro") { filtro = v; ultimo = ""; refrescar(); }
    else if (a === "cancelar") pedirCancelar(Number(b.dataset.id));
    else if (a === "guardar") guardarConfig();
    else if (a === "crear-cuenta") crearCuenta();
    else if (a === "clave-propia") cambiarPropia();
    else if (a === "clave-otro") cambiarDeOtro(Number(b.dataset.id), b.dataset.usuario);

});
$("#contenido").addEventListener("input", (ev) => { if (ev.target.id === "c-t" || ev.target.id === "c-cap") vistaPrevia(); });
$("#secciones").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-accion='seccion']");
    if (b) { seccion = b.dataset.valor; ultimo = ""; refrescar(); }
});

$("#confirmar").addEventListener("click", confirmarCancelar);
$("#volver").addEventListener("click", cerrarModal);
$("#clave-guardar").addEventListener("click", guardarClaveOtro);
$("#clave-volver").addEventListener("click", cerrarModalClave);
$("#modal-clave").addEventListener("click", (ev) => { if (ev.target.id === "modal-clave") cerrarModalClave(); });
$("#clave-nueva").addEventListener("keydown", (ev) => { if (ev.key === "Enter") guardarClaveOtro(); });
$("#modal").addEventListener("click", (ev) => { if (ev.target.id === "modal") cerrarModal(); });
$("#motivo").addEventListener("input", (ev) => { $("#cuenta").textContent = ev.target.value.length + "/120"; limpiarError(); });
$("#motivos").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-motivo]");
    if (b) { $("#motivo").value = b.dataset.motivo; $("#cuenta").textContent = b.dataset.motivo.length + "/120"; limpiarError(); }
});
setInterval(refrescar, 4000);

// ---------- INICIO ----------
async function iniciar() {
    rid = leerRestauranteSesion();          // el restaurante sale del token, no de un selector
    if (!rid) { location.href = "login.html"; return; }
    try {
        R = (await listarRestaurantes()).map((r) => ({ id: r.id, n: r.nombre, t: r.tiempoPrepMin, cap: r.capacidad || 1 }));
    } catch (e) {
        toast(e.message, true);
        return;
    }
    const mio = R.find((r) => r.id === rid);
    if (!mio) { toast("No se encontró el restaurante de esta sesión.", true); return; }
    $("#nombreRest").textContent = mio.n;
    refrescar();
}
iniciar();
