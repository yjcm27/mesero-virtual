# Mesero Virtual

Sistema web de pedidos para **plazoletas de comidas**. El cliente escanea el código QR de su mesa, elige un restaurante, arma su carrito, envía el pedido y sigue su estado desde el navegador del celular, sin descargar nada ni registrarse. Cada restaurante gestiona su menú, su cocina y sus entregas desde pantallas propias, con **inicio de sesión y permisos por rol**, y el administrador consulta ventas, pedidos, configuración y cuentas.

> **Estado (v2.1):** frontend, backend (API REST) y base de datos MySQL integrados, con **autenticación y autorización por roles desde el backend**. El pago es **simulado**.
>
> **Aviso sobre GitHub Pages:** la versión publicada **no funciona**, porque el frontend necesita el backend y MySQL, que corren en el computador de quien instala el proyecto. Sigue la sección [Instalación y ejecución](#instalación-y-ejecución).

## Módulos

| Módulo | Archivo | Quién lo usa | Qué hace |
|---|---|---|---|
| Ingreso del personal | `login.html` | Cocina, mostrador y administrador | Usuario y contraseña; el servidor devuelve el rol y lleva a la pantalla correspondiente. |
| Cliente | `index.html` | Cliente en la mesa | Sesión por QR (simulado) asignada por el servidor, menú, personalización, carrito, pago simulado, seguimiento, cancelación y alarma de pedido listo. «Mis pedidos» se carga desde la API. |
| Gestión del menú | `gestion.html` | Administrador | CRUD de productos de **su** restaurante, con validación de alérgenos y foto. |
| Cocina | `cocina.html` | Cocina | Pedidos pagados en orden de llegada, sin precios; las observaciones deben marcarse como leídas antes de iniciar. |
| Mostrador | `mostrador.html` | Encargado de entregas | Recibe los pedidos listos y los marca como entregados. |
| Pantalla de pedidos listos | `listos.html` | Pantalla pública del local | Muestra solo el número de los pedidos listos. Se abre desde el Mostrador con un token de rol `pantalla`, de solo lectura. |
| Administrador | `admin.html` | Administración | **Ventas**, **Pedidos** (cancelación con motivo), **Configuración** y **Usuarios** (crear cuentas de cocina y mostrador, cambiar contraseñas). |

### Roles y seguridad

- El **rol, el restaurante y la sesión salen siempre del token** firmado por el servidor, nunca de la petición.
- **401** sin token o con token falso o vencido; **403** con rol incorrecto, restaurante ajeno o sesión ajena.
- Las contraseñas se guardan con **hash bcrypt**; el secreto de firma vive en `.env`.
- **No hay registro público.** Los administradores se siembran con `backend/database/crearUsuarios.js`; el administrador solo crea cuentas de cocina y mostrador de su propio restaurante.
- La pantalla de listos usa un token propio que solo permite leer los pedidos listos de su restaurante.
- Detalle completo en [`backend/README.md`](backend/README.md).

### Ciclo de un pedido

`Enviando` → (pago confirmado) `En espera` → `En preparación` → `Listo` → `Entregado`

Estados alternos: `Pago no confirmado` y `Cancelado`. El cliente solo cancela en «En espera»; el administrador cancela con motivo.

## Arquitectura

```
Navegador (HTML + CSS + JS)  ──HTTP/JSON + token──▶  API REST (Node.js + Express)  ──SQL──▶  MySQL
        js/api.js                                      backend/src                       mesero_virtual
```

Capas del backend: rutas (con guardias de seguridad), controladores, servicios (reglas de negocio y de seguridad), repositorios (todo el SQL), modelos, y errores y middlewares (400, 401, 403, 404, 409, 422).

### Base de datos

Seis tablas en `backend/database/schema.sql`: `restaurantes`, `productos`, `pedidos`, `pedido_items`, `usuarios` y `sesiones`.

## Estructura del proyecto

```
mesero-virtual/
├── index.html · login.html · gestion.html · cocina.html · mostrador.html · listos.html · admin.html
├── css/        styles.css, mostrador.css, admin.css
├── js/         api.js (conexión y token), app.js, login.js, gestion.js, cocina.js,
│               mostrador.js, listos.js, admin.js
├── img/        logos
└── backend/
    ├── database/   schema.sql, seed.sql, crearUsuarios.js
    ├── docs/       pruebas-api.http (v2.0, sin autenticación)
    ├── pruebas-seguridad.http
    ├── src/        app.js, server.js, config, routes, controllers, services,
    │               repositories, models, middlewares, errors, utils
    ├── test/ · testing/
    ├── .env.example
    └── package.json
```

## Requisitos

- **Node.js 20.6 o superior**
- **MySQL 8** (o MariaDB) y **MySQL Workbench**
- **VS Code** con las extensiones **Live Server** y **REST Client**
- Git

## Instalación y ejecución

### 1. Clonar el repositorio

```bash
git clone https://github.com/yjcm27/mesero-virtual.git
cd mesero-virtual
```

### 2. Crear la base de datos

1. En MySQL Workbench: **File → Open SQL Script** y elige `backend/database/schema.sql`. Ejecútalo con el rayo (crea la base `mesero_virtual` y sus seis tablas).
2. Abre y ejecuta `backend/database/seed.sql` (4 restaurantes y 11 productos). Debe ejecutarse **una sola vez y después del esquema**.

### 3. Configurar las variables de entorno

```bash
cd backend
copy .env.example .env      # en Linux/macOS: cp .env.example .env
```

Abre `backend/.env` y completa:

| Variable | Significado |
|---|---|
| `PORT`, `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Conexión a MySQL |
| `JWT_SECRET` | Secreto de firma de los tokens (texto largo y aleatorio) |
| `JWT_EXPIRA_PERSONAL`,
| `JWT_EXPIRA_PANTALLA` | Duración del token de la pantalla de listos (`12h`) |
`JWT_EXPIRA_CLIENTE` | Duración de los tokens (`8h`, `6h`) |
| `ADMIN_PASSWORD_DEMO`, `COCINA_PASSWORD_DEMO`, `MOSTRADOR_PASSWORD_DEMO` | Contraseñas de las cuentas iniciales (mínimo 8 caracteres) |

Para generar un secreto: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

> `.env` contiene credenciales y **no se sube al repositorio**.

### 4. Instalar, crear usuarios y arrancar

```bash
npm install
node --env-file=.env database/crearUsuarios.js
npm start
```

El script crea, por cada restaurante, `administrador_rN`, `cocina_rN` y `mostrador_rN` (por ejemplo `administrador_r1`). La API queda en `http://localhost:3000/api`; comprueba `http://localhost:3000/api/salud`.

### 5. Abrir el frontend

Con **Live Server**, abre `index.html` (cliente) o `login.html` (personal), en `http://127.0.0.1:5500`. **No** abras los archivos con doble clic. El backend debe estar encendido.

> El token vive en `sessionStorage`, que es **por pestaña**: abre cliente y personal en pestañas separadas.

### Probar el ciclo completo

1. En `index.html` pulsa **Simular escaneo**, envía un pedido y pulsa **Demo: llega el comprobante**.
2. En otra pestaña, `login.html` como `cocina_r1`: marca la observación leída, inicia la producción y márcalo listo (en el cliente suena la alarma).
3. Entra como `mostrador_r1` y marca el pedido como entregado.
4. Entra como `administrador_r1` y revisa **Ventas**, **Pedidos** y **Usuarios**.

## Pruebas

```bash
cd backend
npm test
```

**78 pruebas automáticas**, incluidos los casos de acceso autorizado y de rechazo (401, 403, 409). Las pruebas manuales de seguridad están en `backend/pruebas-seguridad.http`.

## Notas y limitaciones

- El **pago es simulado**.
-- El token de la pantalla de listos no se puede revocar: se apaga cerrando su pestaña y vence solo (12 h por defecto).
- Los tokens se guardan en `sessionStorage`; en producción se usarían cookies `HttpOnly`.
- **GitHub Pages ya no sirve** para este proyecto.
- Mejora futura: interfaces con React, Vue o Angular.

## Tecnologías

HTML, CSS y JavaScript puro en el frontend; Node.js, Express, `mysql2`, `jsonwebtoken` y `bcryptjs` en el backend; MySQL como base de datos. Tipografía Bricolage Grotesque.

## Equipo

| Integrante | Rol | GitHub |
|---|---|---|
| Youler | Desarrollo del proyecto | [@yjcm27](https://github.com/yjcm27) |
| Nixon | Desarrollo del proyecto | [@nicwilmer-wq](https://github.com/nicwilmer-wq) |

## Cómo colaborar

1. Crea una rama desde `main` (`git checkout -b feature/nombre`).
2. Haz commits pequeños con mensajes descriptivos (`feat:`, `fix:`, `docs:`, `chore:`).
3. Sube la rama y abre un pull request hacia `main`.
4. Nunca subas el archivo `.env`.
