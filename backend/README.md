# Mesero Virtual — Backend (API REST)

API del sistema de pedidos para plazoletas de comidas **Mesero Virtual**. Implementa los módulos de **Productos**, **Pedidos**, **Sesiones del cliente** y **Cuentas del personal**, con arquitectura en capas, programación orientada a objetos, **autenticación y autorización por roles** y persistencia en MySQL.
> Para instalar y ejecutar todo el proyecto (frontend, backend y base de datos), consulta el [README principal](../README.md). Este documento detalla la API.

## Tecnologías
- **Node.js 20.6 o superior** (módulos ES y clases)
- **Express 4**, **MySQL / MariaDB** con **mysql2**
- **jsonwebtoken** (tokens firmados) y **bcryptjs** (contraseñas con hash)
- **node:test**: pruebas automáticas
- **Git y GitHub**

## Arquitectura en capas

```
Cliente (frontend)
      │  petición HTTP (JSON + token)
      ▼
  Rutas (+ middleware de seguridad) ──► Controladores ──► Servicios ──► Repositorios ──► MySQL
```

| Capa | Carpeta | Responsabilidad |
|---|---|---|
| Rutas | `src/routes` | Asocian URL y método HTTP con el controlador y aplican los guardias de seguridad |
| Middlewares | `src/middlewares` | `autenticar` (401), `exigirRol` (403) y manejo uniforme de errores |
| Controladores | `src/controllers` | Reciben la petición, llaman al servicio y arman la respuesta |
| Servicios | `src/services` | Reglas de negocio y de seguridad (rol, restaurante, sesión) |
| Repositorios | `src/repositories` | Todo el SQL, con consultas preparadas |
| Modelos | `src/models` | `Producto`, `Pedido`, `ItemPedido` |
| Errores | `src/errors` | `AppError` y sus hijos: 400, 401, 403, 404, 409, 422 |

## Seguridad: autenticación y autorización

**Principio:** el rol, el restaurante y la sesión salen siempre del **token firmado por el servidor**, nunca del cuerpo de la petición.

| Rol | Cómo se obtiene | Qué puede hacer |
|---|---|---|
| `cliente` | `POST /api/sesiones` al escanear el QR; el servidor asigna el número de sesión | Crear y pagar sus pedidos, ver los de su sesión, cancelar en «En espera» |
| `cocina` | Login | Ver pedidos de su restaurante, marcar observación leída, pasar a «En preparación» y «Listo» |
| `mostrador` | Login | Ver pedidos de su restaurante y marcar «Entregado» |
| `administrador` | Login (se siembra desde el servidor) | Gestionar productos, configuración, cancelar con motivo y crear cuentas de cocina y mostrador de **su** restaurante |
| `pantalla` | `POST /api/auth/pantalla`, pedido por el mostrador o el administrador | Solo leer los pedidos listos de su restaurante (id, número y hora) |

- **401**: sin token, token falso o vencido. **403**: rol incorrecto, restaurante ajeno o sesión ajena.
- Las contraseñas se guardan con **hash bcrypt**. El secreto de firma y las contraseñas de demostración viven en `.env` (nunca en el repositorio).
- El `origen` de una cancelación se deduce del rol del token; lo que envíe el cuerpo se ignora.
- **No existe registro público.** Los administradores se siembran con `database/crearUsuarios.js`; el administrador solo puede crear cuentas de cocina y mostrador, y nunca otros administradores.

## Instalación y ejecución
1. Instala **Node.js 20.6+** y **MySQL**. Enciende MySQL.
2. Crea la base y los datos (desde `backend`):
   ```
   mysql -u root -p < database/schema.sql
   mysql -u root -p < database/seed.sql
   ```
   (o ejecútalos en MySQL Workbench, en ese orden).
3. Copia `.env.example` como `.env` y completa:
   - `DB_PASSWORD` (tu contraseña de MySQL)
   - `JWT_SECRET` (texto largo y aleatorio; genera uno con `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`)
   - `ADMIN_PASSWORD_DEMO`, `COCINA_PASSWORD_DEMO`, `MOSTRADOR_PASSWORD_DEMO` (mínimo 8 caracteres)
4. Instala y crea los usuarios iniciales (un administrador, una cocina y un mostrador por restaurante):
   ```
   npm install
   node --env-file=.env database/crearUsuarios.js
   ```
   Los usuarios quedan como `administrador_r1`, `cocina_r1`, `mostrador_r1`, `administrador_r2`, etc.
5. Arranca: `npm start`. Comprueba http://localhost:3000/api/salud.
6. Abre el frontend con **Live Server** (`http://127.0.0.1:5500`): `index.html` para el cliente y `login.html` para el personal. El backend debe estar encendido.

## Endpoints

`P` = público · `C` = cliente · `K` = cocina · `Mo` = mostrador · `A` = administrador

| Método | Ruta | Acceso |
|---|---|---|
| POST | `/api/auth/login` | P |
| POST | `/api/auth/pantalla` | Mo, A (token de la pantalla de listos) |
| POST | `/api/sesiones` | P (entrega token de cliente) |
| GET | `/api/restaurantes`, `/api/restaurantes/:id` | P |
| PATCH | `/api/restaurantes/:id/config` | A (su restaurante) |
| GET | `/api/productos`, `/api/productos/:id` | P |
| POST, PUT, PATCH, DELETE | `/api/productos...` | A (su restaurante) |
| POST | `/api/pedidos` | C |
| GET | `/api/pedidos/listos` | pantalla · Mo, A (su restaurante) |
| GET | `/api/pedidos`, `/api/pedidos/:id` | C (su sesión) · K, Mo, A (su restaurante) |
| PATCH | `/api/pedidos/:id/pago` | C |
| PATCH | `/api/pedidos/:id/observacion-leida` | K, A |
| PATCH | `/api/pedidos/:id/estado` | K (En preparación, Listo) · Mo (Entregado) · A |
| PATCH | `/api/pedidos/:id/cancelar` | C (solo «En espera») · A (con motivo) |
| GET, POST | `/api/usuarios` | A |
| PATCH | `/api/usuarios/yo/password`, `/api/usuarios/:id/password` | A |

## Reglas de negocio
**Productos:** nombre único por restaurante, precio entero hasta 500000, alérgenos obligatorios con declaración, bloqueo de `<` y `>`.
**Pedidos:** cantidad 1 a 10; no se piden productos agotados; el total lo calcula el servidor; numeración `sesión-restaurante-consecutivo`; transacción todo o nada; Cocina debe marcar la observación como leída antes de iniciar; el cliente cancela solo en «En espera».
**Ciclo:** Enviando → En espera → En preparación → Listo → Entregado (más «Pago no confirmado» y «Cancelado»).

## Pruebas
```
npm test
```
Ejecuta **78 pruebas automáticas** (modelos, repositorios, servicios, controladores y seguridad) sobre una base en memoria; no necesitan MySQL. Incluyen los casos de acceso autorizado y de rechazo (401, 403, 409).

Las pruebas manuales de seguridad están en `pruebas-seguridad.http` (extensión REST Client de VS Code). `docs/pruebas-api.http` es de la versión v2.0, sin autenticación.
Las pruebas de API de la matriz AA3 y de la pantalla de listos están en `pruebas-aa3.http`.

## Limitaciones y trabajo futuro
- - El token de la pantalla de listos no se puede revocar: se apaga cerrando su pestaña y vence según `JWT_EXPIRA_PANTALLA` (12 h por defecto).
- El pago es simulado.
- Los tokens se guardan en `sessionStorage`; en producción se usarían cookies `HttpOnly`.
- Mejora futura: interfaces con React, Vue o Angular, como recomendó la instructora.