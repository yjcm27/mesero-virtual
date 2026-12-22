// ===== Mesero Virtual: pantalla de pedidos listos (conectada a la API) =====
// Muestra SOLO el número de los pedidos Listos del restaurante.
// El Mostrador abre esta página con un token de rol "pantalla" en el hash (#t=...).
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

let conSonido = false;   // el navegador solo deja sonar tras un toque del usuario
let conocidos = null;    // pedidos que ya estaban en pantalla (para marcar los nuevos)
let ultimo = "";

// Toma el token del hash, lo guarda en esta pestaña y lo quita de la dirección
function recibirToken() {
    const token = new URLSearchParams(location.hash.slice(1)).get("t");
    if (!token) return;
    history.replaceState(null, "", location.pathname);
    try {
        const datos = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
        guardarSesion({ token, rol: datos.rol, restauranteId: datos.restauranteId });
    } catch (e) { /* token mal formado: la pantalla queda sin activar */ }
}

const activa = () => !!leerToken() && leerRol() === "pantalla";

function bloquear() {
    ultimo = "bloqueo";
    $("#grid").innerHTML = `<div id="bloqueo">🔒 Pantalla no activada. Actívala desde el Mostrador del restaurante.</div>`;
}

function pitido() {
    if (!conSonido) return;
    try {
        const c = new (window.AudioContext || window.webkitAudioContext)(), g = c.createGain(), x = c.createOscillator();
        g.gain.value = 0.2;
        x.frequency.value = 988;
        x.connect(g);
        g.connect(c.destination);
        x.start();
        x.stop(c.currentTime + 0.3);
    } catch (e) { /* sin sonido */ }
}

async function pintar() {
    if (!activa()) return bloquear();
    let listos;
    try {
        listos = (await listarListos()).sort((a, b) => a.listoEn - b.listoEn);
    } catch (e) {
        if (!leerToken()) bloquear();   // 401: el token venció o no es válido
        return;                         // sin conexión: se reintenta en el próximo ciclo
    }
    const firma = JSON.stringify(listos.map((o) => o.id));
    if (firma === ultimo) return;
    ultimo = firma;
    const nuevos = conocidos ? listos.filter((o) => !conocidos.has(o.id)) : [];
    if (nuevos.length) pitido();
    $("#grid").innerHTML = listos.length
        ? listos.map((o) => `<div class="ficha ${nuevos.includes(o) ? "nueva" : ""}"><div class="num">${esc(o.numero)}</div><div class="ok">✔ Listo para recoger</div></div>`).join("")
        : `<div class="vacio">No hay pedidos listos por ahora</div>`;
    conocidos = new Set(listos.map((o) => o.id));
}

$("#sonido").onclick = () => {
    conSonido = !conSonido;
    $("#sonido").textContent = conSonido ? "🔊 Sonido activado" : "🔇 Sonido apagado";
    pitido();
};

async function arrancar() {
    recibirToken();
    if (activa()) {
        try {
            const mio = (await listarRestaurantes()).find((r) => r.id === leerRestauranteSesion());
            if (mio) $("#nombre").textContent = "Pedidos listos · " + mio.nombre;
        } catch (e) { /* sin nombre: la pantalla sigue funcionando */ }
    }
    await pintar();
    setInterval(pintar, 3000);   // consulta la API cada 3 segundos
}
arrancar();