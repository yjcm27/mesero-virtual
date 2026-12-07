// ===== Ingreso del personal =====
// El servidor devuelve el rol; aquí solo se decide a qué pantalla ir.
const DESTINO = {
  administrador: "admin.html",
  cocina: "cocina.html",
  mostrador: "mostrador.html"
};

const form = document.getElementById("formLogin");
const errorEl = document.getElementById("error");
const botonEntrar = document.getElementById("entrar");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  errorEl.textContent = "";
  botonEntrar.disabled = true;
  try {
    const r = await iniciarSesionPersonal(
      document.getElementById("usuario").value.trim(),
      document.getElementById("password").value
    );
    const destino = DESTINO[r.rol];
    if (!destino) throw new Error("Este usuario no tiene una pantalla asignada.");
    location.href = destino;
  } catch (err) {
    errorEl.textContent = err.message;
    document.getElementById("password").value = "";
    botonEntrar.disabled = false;
  }
});