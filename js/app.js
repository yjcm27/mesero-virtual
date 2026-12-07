// ===== Mesero Virtual: lógica de la interfaz del cliente =====
// Los restaurantes y sus productos llegan de la API (ver iniciar() al final)
let R = [];

// ===== AYUDAS GENERALES =====

const pic = (p) => `<div class="emo">${p.img ? `<img src="${p.img}" alt="">` : esc(p.n.charAt(0).toUpperCase())}</div>`;

// Atajos: $ busca un elemento, M da formato de pesos
const $ = (s) => document.querySelector(s), M = (n) => "$" + n.toLocaleString("es-CO");

// Estado de la app: todo lo que cambia mientras el cliente usa la página
const S = { cat: "ALL", v: "qr", rid: null, sess: null, carts: {}, orders: [], plat: "android", n: 1041, oid: 0, closed: false, t: null, al: null };

// Orden de los estados del pedido y color de cada uno
const PATH = ["En espera", "En preparación", "Listo", "Entregado"], COL = { "Enviando": "--blue", "En espera": "--acc", "En preparación": "--blue", "Listo": "--ok", "Entregado": "--mut", "Cancelado": "--red", "Pago no confirmado": "--red" };

// ===== PERSISTENCIA DE LA SESIÓN (sobrevive a recargar la página) =====
const KEY = "mv_sesion";

// Solo se guarda la sesión y el cierre. Los pedidos se cargan siempre desde la API.
function guardar() {
  try { sessionStorage.setItem(KEY, JSON.stringify({ closed: S.closed, sess: S.sess })); }
  catch (e) { /* almacenamiento bloqueado: se sigue sin guardar */ }
}

// Convierte un pedido de la API al formato de esta pantalla
const dePedidoApi = (p) => ({
  id: p.id, rid: p.restauranteId, no: p.numero, total: p.total, st: p.estado,
  t0: p.pagadoEn || 0, al: false, motivo: p.motivoCancelacion || "",
  items: (p.items || []).map((l) => ({
    q: l.cantidad, rm: l.quitar || [], obs: l.observacion || "",
    p: (R_(p.restauranteId)?.P.find((x) => x.id === l.productoId)) || { id: l.productoId, n: l.nombre, $: l.precioUnitario, al: [], i: [] }
  }))
});

// El servidor devuelve solo los pedidos de la sesión del token
async function cargarPedidos() {
  const lista = await pedir("/pedidos");
  const completos = await Promise.all(lista.map(async (p) => dePedidoApi(p.items ? p : await obtenerPedido(p.id))));
  return completos.sort((a, b) => a.id - b.id);
}

async function restaurar() {
  try {
    const d = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (!d) return;
    S.closed = !!d.closed;
    if (!d.sess || !R.length) return;
    if (!leerToken() || leerRol() !== "cliente") return;   // sin token no hay sesión válida
    S.sess = d.sess;
    S.orders = await cargarPedidos();
    S.v = S.orders.length ? "orders" : "rests";
  } catch (e) {
    console.error("Sesión inválida o vencida, se descarta:", e);
    sessionStorage.removeItem(KEY);
    S.sess = null; S.orders = [];
  }
}

// sh abre la hoja inferior (modal), cl la cierra
const sh = (h) => {
  $("#shc").innerHTML = h;
  $("#sh").classList.remove("hide");
}, cl = () => $("#sh").classList.add("hide");
const R_ = (id) => R.find((r) => r.id === id), tag = (s) => `<span class="tag" style="color:var(${COL[s]})">${s}</span>`;

// Logo del robot mesero (versión clara y versión oscura, están en la carpeta img)
const logo = (h) => `<img class="lg l" alt="Mesero Virtual" style="height:${h}px" src="img/logo-claro.png"><img class="lg d" alt="" style="height:${h}px" src="img/logo-oscuro.png">`;

// ===== VALIDACIONES Y AVISOS =====
// esc evita que el texto del cliente se interprete como código HTML
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]), MAXQ = 10, MAXOBS = 140;
let tt;

// Aviso temporal en la parte de arriba (verde = bien, rojo = error)
function toast(m, bad) {
  const e = $("#toast");
  e.textContent = m;
  e.className = "on" + (bad ? " bad" : "");
  clearTimeout(tt);
  tt = setTimeout(() => e.className = "", 2600);
}

// Muestra un error dentro de la hoja del producto
function err(m, sel) {
  const e = $("#er");
  if (e) {
    e.textContent = m;
    e.classList.remove("shake");
    void e.offsetWidth;
    e.classList.add("shake");
  } else toast(m, 1);
  const x = sel && $(sel);
  if (x) {
    x.closest("label").classList.add("inv");
    x.focus();
  }
  return false;
}

// ===== PANTALLAS DEL CLIENTE =====
// Texto de ingredientes quitados y observaciones de un producto
const lines = (l) => (l.rm || []).map((x) => `<div class="mut" style="color:var(--red);font-weight:800">SIN ${x.toLowerCase()}</div>`).join("") + (l.obs ? `<div class="mut">Obs.: ${esc(l.obs)}</div>` : "");

// Dibuja la pantalla según el estado actual
function render() {
  guardar();
  const A = $("#app");
  if (!S.sess) {
    A.innerHTML = welcome();
    return;
  }
  const act = S.orders.filter((o) => !["Entregado", "Cancelado"].includes(o.st)).length, c = S.carts[S.rid] || [], n = c.reduce((s, i) => s + i.q, 0);
  A.innerHTML = `<div class="top">${logo(38)}<div class="col"><b>Mesa 8</b><div class="mut">Sesión #${S.sess.n}</div></div><button class="btn alt" onclick="menu()" aria-label="Menú">⋯</button></div>` + (S.v === "orders" ? vOrders() : S.v === "menu" ? vMenu() : vRests()) + (S.v === "menu" && n ? `<button class="btn fab" onclick="cart(${S.rid})"><span>🛒 Carrito (${n})</span><b>${M(c.reduce((s, i) => s + i.p.$ * i.q, 0))}</b></button>` : "") + `<nav><button class="${S.v !== "orders" ? "on" : ""}" onclick="S.v='rests';render()"><span>🍽️</span>Restaurantes</button><button class="${S.v === "orders" ? "on" : ""}" onclick="S.v='orders';render()"><span>🧾</span>Mis pedidos${act ? `<i class="bd">${act}</i>` : ""}</button></nav>`;
}

// Pantalla inicial (simula escanear el QR)
function welcome() {
  return `<div style="text-align:center;padding-top:30px">${logo(150)}<h1>Mesero Virtual</h1>` + (S.closed ? `<div class="card"><h3>Sesión cerrada</h3><p class="mut">Los pedidos en curso se entregan con normalidad. Para pedir de nuevo, escanea el QR de tu mesa.</p></div>` : `<p class="mut">Pide desde tu mesa, sin descargar nada.</p>`) + `<button class="btn full" onclick="scan()">📷 Simular escaneo del QR · Mesa 8</button><p class="mut">Cada escaneo crea una sesión nueva.</p></div>`;
}

async function scan() {
  try {
    const r = await abrirSesionCliente(8);          // el servidor asigna el número y entrega el token
    S.sess = { n: r.sesion, seq: {} };
    S.v = "rests";
    S.closed = false;
    S.carts = {};
    S.orders = [];
    render();
  } catch (e) { toast(e.message, 1); }
}

// Lista de restaurantes
function vRests() {
  return `<h1>¿Qué se te antoja hoy?</h1><p class="mut">Cada restaurante tiene su propio carrito y su propio pedido.</p>` + R.map((r) => {
    const n = (S.carts[r.id] || []).reduce((s, i) => s + i.q, 0);
    return `<button class="card row" style="width:100%;text-align:left" onclick="S.rid=${r.id};S.cat='ALL';S.v='menu';render()"><div class="emo">${esc(r.n.charAt(0).toUpperCase())}</div><div class="col"><h3>${r.n}</h3><div class="mut">${r.c}</div><div class="mut">${r.loc} · ⏱ ${r.tm}</div></div>${n ? `<span class="tag" style="color:var(--acc)">🛒 ${n}</span>` : '<b style="color:var(--acc)">›</b>'}</button>`;
  }).join("");
}

// Menú de un restaurante
function vMenu() {
  const r = R_(S.rid);
  return `<div class="row"><button class="btn alt" onclick="S.v='rests';render()" aria-label="Volver">←</button><h2>${r.n}</h2></div><div class="chips">${["ALL", ...new Set(r.P.map((p) => p.c))].map((c) => `<button class="chip ${c === S.cat ? "on" : ""}" onclick="S.cat='${c}';render()">${c === "ALL" ? "Todo" : c}</button>`).join("")}</div>` + r.P.filter((p) => S.cat === "ALL" || p.c === S.cat).map((p) => `<div class="card"><div class="row"><div class="emo">${pic(p).replace(/^<div class="emo">|<\/div>$/g, "")}</div><div class="col"><h3>${p.n}</h3><div class="mut">${p.d}</div><div class="mut" style="margin-top:2px">${p.al.length ? "⚠ " + p.al.join(" · ") : "Sin alérgenos declarados"}</div></div></div>
 <div class="row sp" style="margin-top:10px"><span class="price">${M(p.$)}</span>${p.x ? '<span class="tag" style="color:var(--mut)">Agotado</span>' : `<button class="btn" onclick="prod(${p.id})">+ Agregar</button>`}</div></div>`).join("");
}

// ===== PRODUCTO Y CARRITO =====
// Abre la hoja del producto
function prod(id) {
  const p = R_(S.rid).P.find((x) => x.id === id);
  if (!p || p.x) return toast("Este producto está agotado.", 1);
  S.t = { p, q: 1, rm: [], obs: "" };
  ps();
}

function ps() {
  const { p, q, rm } = S.t;
  sh(`<div class="row sp"><h2>${p.n}</h2><button class="btn alt" onclick="cl()" aria-label="Cerrar">✕</button></div>
 <h3 style="margin-top:12px">Ingredientes</h3>` + (p.m === "q" ? p.i.map((x, k) => `<label class="row" style="min-height:40px"><input type="checkbox" ${rm.includes(x) ? "" : "checked"} onchange="tg(${k},this.checked)"> ${x}</label>`).join("") + `<div class="mut">Desmarca lo que no quieras.</div>` : `<p class="mut">${p.i.join(" · ")}</p>`) + `<div class="al"><b>⚠ Alérgenos:</b> ${p.al.length ? p.al.join(", ") : "ninguno declarado"}.<br>Si tienes una alergia grave, confírmala con el restaurante.</div>` + (p.al.length ? `<label class="row ack"><input type="checkbox" id="ack" ${S.t.ack ? "checked" : ""} onchange="S.t.ack=this.checked;this.closest('label').classList.remove('inv');$('#er').textContent=''"> Leí los alérgenos y sé que debo confirmar con el restaurante si tengo una alergia grave.</label>` : "") + (p.m !== "n" ? `<h3>Observaciones</h3><textarea maxlength="140" placeholder="Alergias, restricciones o peticiones especiales" oninput="S.t.obs=this.value;$('#cnt').textContent=this.value.length+'/140'">${esc(S.t.obs)}</textarea><div class="mut" id="cnt" style="text-align:right">${S.t.obs.length}/140</div>` : "") + `<div id="er" class="err" role="alert"></div><div class="row sp" style="margin-top:12px"><div class="qty"><button onclick="qd(-1)" aria-label="Menos">−</button><b>${q}</b><button onclick="qd(1)" aria-label="Más">+</button></div><button class="btn col" onclick="addC()">Agregar · ${M(p.$ * q)}</button></div>`);
}

// Cambia la cantidad (máximo 10)
function qd(d) {
  if (d > 0 && S.t.q >= MAXQ) return err("Máximo " + MAXQ + " unidades por producto.");
  S.t.q = Math.max(1, S.t.q + d);
  ps();
}

function tg(k, on) {
  const x = S.t.p.i[k];
  S.t.rm = on ? S.t.rm.filter((y) => y !== x) : [...S.t.rm, x];
}

// Agrega al carrito, validando antes cada regla
function addC() {
  const t = S.t, p = t.p;
  if (!S.sess || S.closed) {
    cl();
    return toast("Tu sesión está cerrada. Escanea el QR de nuevo.", 1);
  }
  if (p.x) return err("Este producto está agotado.");
  if (p.m === "q" && t.rm.length >= p.i.length) return err("Deja al menos un ingrediente en el producto.");
  const o = (t.obs || "").replace(/\s+/g, " ").trim();
  if (/[<>]/.test(o)) return err("Las observaciones no pueden incluir los símbolos < o >.");
  if (o.length > MAXOBS) return err("Las observaciones superan los " + MAXOBS + " caracteres.");
  if (p.al.length && !t.ack) return err("Confirma que leíste los alérgenos para continuar.", "#ack");
  (S.carts[S.rid] = S.carts[S.rid] || []).push({ ...t, obs: o });
  cl();
  render();
  toast("Agregado al carrito ✓");
}

// Carrito de un restaurante
function cart(rid) {
  const c = S.carts[rid] || [];
  if (!c.length) {
    cl();
    toast("Tu carrito está vacío.", 1);
    return;
  }
  const tot = c.reduce((s, i) => s + i.p.$ * i.q, 0);
  sh(`<div class="row sp"><h2>Carrito · ${R_(rid).n}</h2><button class="btn alt" onclick="cl()" aria-label="Cerrar">✕</button></div>` + c.map((l, k) => `<div class="card row sp"><div class="col"><h3>${l.p.n}</h3>${lines(l)}<span class="price">${M(l.p.$ * l.q)}</span></div><div class="qty"><button onclick="cq(${rid},${k},-1)" aria-label="Menos">−</button><b>${l.q}</b><button onclick="cq(${rid},${k},1)" aria-label="Más">+</button></div></div>`).join("") + `<div class="row sp" style="margin-top:12px"><span class="mut">Entrega en Mesa 8</span><h2>${M(tot)}</h2></div><button class="btn full" onclick="pay(${rid},${tot})">Enviar a pagar</button>`);
}

function cq(rid, k, d) {
  const c = S.carts[rid];
  if (!c || !c[k]) return;
  if (d > 0 && c[k].q >= MAXQ) return toast("Máximo " + MAXQ + " unidades por producto.", 1);
  c[k].q += d;
  if (c[k].q <= 0) c.splice(k, 1);
  render();
  cart(rid);
}

// Pantalla de pago simulado
function pay(rid, tot) {
  sh(`<h2>Pago simulado</h2><p class="mut">Aquí irá el pago real. Por ahora, confirma la simulación para enviar tu pedido a ${R_(rid).n}.</p><div class="row sp"><span>Total</span><h2>${M(tot)}</h2></div><button id="pb" class="btn full" onclick="place(${rid})">Confirmar pago (simulado)</button><button class="btn alt full" onclick="cart(${rid})">Volver al carrito</button>`);
}

// Envía el pedido (bloquea el doble toque)
async function place(rid) {
  if (S.busy) return;
  if (!S.sess || S.closed) {
    cl();
    return toast("Tu sesión está cerrada. Escanea el QR de nuevo.", 1);
  }
  const c = S.carts[rid] || [];
  if (!c.length) {
    cl();
    return toast("Tu carrito está vacío o el pedido ya se envió.", 1);
  }
  S.busy = 1;
  const bt = $("#pb");
  if (bt) {
    bt.disabled = true;
    bt.textContent = "Enviando…";
  }
  try {
    const r = await crearPedido({
            restauranteId: rid,
      items: c.map((l) => ({
        productoId: l.p.id, cantidad: l.q,
        ...(l.rm.length ? { quitar: l.rm } : {}),
        ...(l.obs ? { observacion: l.obs } : {})
      }))
    });
    S.orders.push({ id: r.id, rid, no: r.numero, items: c, total: r.total, st: r.estado, t0: 0, al: false });
    S.carts[rid] = [];
    S.v = "orders";
    cl();
    render();
    toast("Pedido enviado ✓");
  } catch (e) {
    if (bt) {
      bt.disabled = false;
      bt.textContent = "Confirmar pago (simulado)";
    }
    toast(e.message, 1);
  } finally {
    S.busy = 0;
  }
}

// ===== PEDIDOS =====
// Tiempo estimado: tiempo del restaurante + pedidos por delante
const est = (o) => {
  const a = R_(o.rid).t + S.orders.filter((x) => x.rid === o.rid && x.id < o.id && ["En espera", "En preparación"].includes(x.st)).length * 4;
  return `${a}–${a + 4} min`;
};

// Lista "Mis pedidos"
function vOrders() {
  const L = [...S.orders].reverse(), live = S.orders.some((o) => !["Entregado", "Cancelado"].includes(o.st));
  return `<h1>Mis pedidos</h1><p class="mut">Sesión #${S.sess.n} · cada restaurante tiene su pedido.</p>` + (S.plat === "ios" && live ? `<div class="note">🍎 Apple no permite enviar avisos sin instalar una app. Mantén esta página abierta y revisa el cronómetro; también verás tu pedido en la pantalla del restaurante.</div>` : "") + (L.length ? L.map((o) => {
    const i = PATH.indexOf(o.st), w = ["En espera", "En preparación"].includes(o.st);
    return `<div class="card"><div class="row sp"><h3>#${o.no}</h3>${tag(o.st)}</div><div class="mut">${R_(o.rid).n} · ${M(o.total)}</div>
 <div style="margin-top:6px">${o.items.map((l) => `<div>${l.q}× ${l.p.n}${lines(l)}</div>`).join("")}</div>` + (i >= 0 ? `<div class="steps">${PATH.map((s, k) => `
  <div class="stp ${k <= i ? "on" : ""}"><i></i>${s}
  </div>`).join("")}</div>` : "") + (w ? `
    <div class="row sp"><span class="mut">Tiempo estimado: <b style="color:var(--tx)">${est(o)}</b></span>
    <span class="mut">⏱ <b data-t="${o.t0}">0:00</b></span></div>` : "") + (o.st === "Enviando" ? `<div class="mut">Esperando el comprobante de pago…</div>
      <button class="btn demo full" onclick="adv(${o.id})">▶ Demo: llega el comprobante</button>
      <button class="btn demo full" onclick="nopay(${o.id})">▶ Demo: pasan 5 min sin comprobante</button>` : "") + (o.st === "Pago no confirmado" ? `
        <div class="note">No pudimos confirmar el pago. Puedes reintentar sin duplicar el pedido.</div><button class="btn full" onclick="retry(${o.id})">Reintentar pago</button>` : "") + (o.st === "En espera" ? `
          <button class="btn alt full" onclick="cancel(${o.id})">Cancelar pedido</button>` : "") + (o.st === "Cancelado" ? `<div class="note" style="border-color:var(--red)">${o.motivo ? "Motivo: " + esc(o.motivo) + "<br>" : ""}Reembolso pendiente.</div>` : "") + (o.st === "Listo" ? `<div class="note" style="border-color:var(--ok)">✅ ¡Tu pedido está listo! Pasa por él al restaurante.</div>` : "") + (S.plat === "android" && (w || o.st === "Enviando") ? `
          <button class="btn ${o.al ? "ok" : "alt"} full" onclick="o_al(${o.id})">${o.al ? "🔔 Aviso activado (se repite 2–3 veces, cada 30 s)" : "🔔 Avísame cuando esté listo"}</button>` : "") + `</div>`;
  }).join("") : `<div class="card" style="text-align:center"><div style="font-size:40px">🧾</div><p class="mut">Aún no tienes pedidos en esta sesión.</p></div>`);
}
const ord = (id) => S.orders.find((o) => o.id === id);

// Avanza el estado del pedido (reintenta el pago si es necesario) y avisa al cliente si el pedido está listo
async function adv(id) {
  const o = ord(id);
  if (!o || ["Entregado", "Cancelado", "Pago no confirmado"].includes(o.st)) return;
  try {
    const antes = o.st;
    const r = antes === "Enviando" ? await confirmarPago(id, true) : await cambiarEstado(id, PATH[PATH.indexOf(antes) + 1]);
    o.st = r.estado;
    if (r.pagadoEn) o.t0 = r.pagadoEn;
    if (o.st === "Listo" && antes !== "Listo") ring(o);
  } catch (e) { toast(e.message, 1); }
  render();
}

async function nopay(id) {
  const o = ord(id);
  if (!o || o.st !== "Enviando") return;
  try {
    const r = await confirmarPago(id, false);
    o.st = r.estado;
  } catch (e) { return toast(e.message, 1); }
  render();
}

async function retry(id) {
  const o = ord(id);
  if (!o || o.st !== "Pago no confirmado") return;
  try {
    const r = await confirmarPago(id, true);
    o.st = r.estado;
    if (r.pagadoEn) o.t0 = r.pagadoEn;
  } catch (e) { return toast(e.message, 1); }
  render();
}

// Cancelación: solo permitida en "En espera"
async function doCancel(id) {
  const o = ord(id);
  cl();
  if (!o) return;
  try {
    const r = await cancelarPedido(id, "cliente");
    o.st = r.estado;
  } catch (e) {
    toast(e.message, 1);
    return sincronizar();
  }
  render();
  toast("Pedido cancelado");
}

function cancel(id) {
  if (ord(id).st !== "En espera") return toast("Ya no puedes cancelar: cocina inició la producción.", 1);
  sh(`<h2>¿Cancelar el pedido?</h2><p class="mut">Solo puedes cancelar antes de que cocina inicie la producción.</p><button class="btn red full" onclick="doCancel(${id})">Sí, cancelar</button><button class="btn alt full" onclick="cl()">No, mantenerlo</button>`);
}

function o_al(id) {
  const o = ord(id);
  o.al = !o.al;
  render();
}

// ===== ALARMA Y SESIÓN =====
// Alarma "din, din, din"
function beep() {
  try {
    const c = new (window.AudioContext || window.webkitAudioContext)(), g = c.createGain();
    g.connect(c.destination);
    [0, 0.25, 0.5].forEach((d) => {
      const x = c.createOscillator();
      x.frequency.value = 1100;
      x.connect(g);
      g.gain.setValueAtTime(0.25, c.currentTime + d);
      g.gain.setValueAtTime(0, c.currentTime + d + 0.15);
      x.start(c.currentTime + d);
      x.stop(c.currentTime + d + 0.16);
    });
  } catch (e) {
  }
}

function ring(o) {
  const go = () => {
    beep();
    if (S.plat === "android" && navigator.vibrate) navigator.vibrate([200, 100, 200]);
  };
  go();
  clearInterval(S.al);
  S.al = setInterval(go, 1800);
  sh(`<div class="ring">🔔</div><h2 style="text-align:center">¡Tu pedido #${o.no} está listo!</h2><p class="mut" style="text-align:center">${R_(o.rid).n} · pasa por él mientras está caliente.</p><button class="btn ok full" onclick="stop()">Entendido, ya voy por él</button>`);
}

function stop() {
  clearInterval(S.al);
  cl();
}

// Menú de la sesión, aviso de inactividad y cierre
function menu() {
  sh(`<div class="row sp"><h2>Mesa 8 · Sesión #${S.sess.n}</h2><button class="btn alt" onclick="cl()" aria-label="Cerrar">✕</button></div>
 <h3 style="margin-top:12px">Tu teléfono (demo)</h3><div class="row" style="margin-top:8px"><button class="chip ${S.plat === "android" ? "on" : ""}" onclick="S.plat='android';render();menu()">Android</button><button class="chip ${S.plat === "ios" ? "on" : ""}" onclick="S.plat='ios';render();menu()">iPhone</button></div>
 <button class="btn demo full" onclick="idle()">▶ Demo: 50 min sin actividad</button><button class="btn red full" onclick="end()">Terminé</button>`);
}

function idle() {
  sh(`<h2>¿Sigues ahí?</h2><p class="mut">Por inactividad, tu sesión se cerrará en 10 minutos. Los pedidos en curso no se cancelan.</p><button class="btn full" onclick="cl()">Sigo aquí</button><button class="btn alt full" onclick="end()">Terminé</button>`);
}

function end() {
  sh(`<h2>¿Cerrar la sesión?</h2><p class="mut">Los pedidos en curso se entregan con normalidad, pero no podrás pedir más. Para pedir de nuevo tendrás que escanear el QR.</p><button class="btn red full" onclick="S.sess=null;S.closed=true;cerrarSesionPersonal();cl();render()">Sí, terminé</button><button class="btn alt full" onclick="cl()">Volver</button>`);
}

// Cronómetro de cada pedido (se actualiza cada segundo)
setInterval(() => document.querySelectorAll("[data-t]").forEach((e) => {
  const s = Math.max(0, Math.floor((Date.now() - e.dataset.t) / 1000));
  e.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}), 1000);

async function iniciar() {
  try { R = await cargarMenuCliente(); }
  catch (e) { toast(e.message, 1); }
  try { await restaurar(); } catch (e) { console.error("restaurar:", e); }
  try { render(); } catch (e) {
    console.error("render:", e);
    sessionStorage.removeItem(KEY);                // si no puede dibujar, limpia y reintenta
    S.sess = null; S.orders = [];
    render();
  }
  sincronizar();
}
iniciar();


// Consulta la API cada 3 segundos para enterarse de los cambios que hace Cocina
async function sincronizar() {
  if (!S.sess) return;
  if (!leerToken()) { S.sess = null; S.orders = []; render(); return; }   // el token venció
  let cambio = false;
  for (const o of S.orders.filter((x) => !["Entregado", "Cancelado"].includes(x.st))) {
    try {
      const r = await obtenerPedido(o.id);
      if (r.estado !== o.st) {
        o.st = r.estado;
        if (r.motivoCancelacion) o.motivo = r.motivoCancelacion;
        if (r.pagadoEn) o.t0 = r.pagadoEn;
        cambio = true;
        if (o.st === "Listo") ring(o);
      }
    } catch (e) { /* sin conexión: se intenta de nuevo en el próximo ciclo */ }
  }
  if (cambio) render();
}
setInterval(sincronizar, 3000);
