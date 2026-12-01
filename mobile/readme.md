# Mesero Virtual: módulo móvil (Android)

Aplicación Android nativa (Java, vistas XML) que consume la API REST del proyecto **Mesero Virtual** para consultar el menú de un restaurante de la plazoleta de comidas.

Evidencia: **GA8-220501096-AA2-EV02**, desarrollo de módulos móviles según requerimientos del proyecto.

## 1. Funcionalidad

| Elemento | Descripción |
|---|---|
| Propósito | Consultar el menú de un restaurante desde el celular. |
| Usuario | Cliente de la plazoleta que quiere ver productos, precios y alérgenos. |
| Requerimiento atendido | Visualización de productos y consulta del detalle de un registro. |
| Alcance | Solo lectura. No incluye pedidos, pagos ni inicio de sesión. |

**Pantalla principal**

- Spinner para elegir el restaurante.
- Campo de búsqueda con validación y botón **Buscar**.
- Lista de productos con inicial, nombre, descripción, alérgenos, precio y etiqueta **Agotado** cuando no hay disponibilidad.
- Estados de pantalla: indicador de carga, lista vacía y error de conexión con botón **Reintentar**.

**Pantalla de detalle** (se abre al tocar un producto mediante un Intent explícito)

- Nombre, categoría, precio, disponibilidad (verde o rojo), descripción, ingredientes y alérgenos.

**Validación de la búsqueda**

- Máximo 30 caracteres.
- No admite los símbolos `<` ni `>`.

## 2. Endpoints consumidos

La URL base está en una sola constante: `ApiClient.BASE_URL`.

| Método | Ruta | Datos de entrada | Respuesta |
|---|---|---|---|
| GET | `/api/restaurantes` | Ninguno | Arreglo JSON de restaurantes: `id`, `nombre`, `categoria`, `local`, `tiempoPrepMin`, `capacidad`. |
| GET | `/api/productos` | `restauranteId` (obligatorio) y `q` (texto de búsqueda, opcional) | Arreglo JSON de productos: `id`, `restauranteId`, `nombre`, `categoria`, `precio`, `descripcion`, `ingredientes[]`, `alergenos[]`, `modo`, `imagenUrl`, `disponible`. |

Ejemplo: `GET http://10.0.2.2:3000/api/productos?restauranteId=1&q=burger`

Notas:

- La pantalla de detalle no hace otra petición: recibe el producto ya leído de la lista.
- La app **no lee `imagenUrl`**, porque puede contener una imagen completa en base64 y haría pesada la respuesta.
- La API no usa llaves ni credenciales, y la app no guarda datos sensibles.

## 3. Tecnología

| Componente | Valor |
|---|---|
| Lenguaje | Java 11, vistas XML (sin librerías externas) |
| Entorno | Android Studio Rabbit 2 (2026.2.2 Patch 1) |
| minSdk / targetSdk / compileSdk | 24 / 36 / 37 |
| Red | `HttpURLConnection` dentro de un `ExecutorService` |
| JSON | `org.json` (incluido en Android) |
| Hilo de interfaz | `Handler` con el `Looper` principal |
| Permisos | `INTERNET` |
| Tráfico HTTP | `usesCleartextTraffic="true"` (la API usa HTTP sin cifrar) |

## 4. Estructura

```
mobile/
├── app/src/main/
│   ├── AndroidManifest.xml
│   ├── java/com/example/meserovirtualmovil/
│   │   ├── MainActivity.java      # lista, búsqueda y estados
│   │   ├── DetalleActivity.java   # detalle del producto
│   │   ├── ApiClient.java         # peticiones HTTP y BASE_URL
│   │   ├── Producto.java
│   │   └── Restaurante.java
│   └── res/                       # layouts, colores, tema y logo
└── build.gradle.kts
```

## 5. Requisitos para probarlo

- Backend de Mesero Virtual en ejecución (Node.js 20.6 o superior).
- MySQL con la base `mesero_virtual`.
- Un emulador de Android. Se probó con *Medium Phone API 37.0*.
- Para compilar desde el código: Android Studio.

## 6. Instalación y prueba (emulador)

### 6.1 Levantar el backend

1. Clonar el repositorio:
   ```
   git clone https://github.com/yjcm27/mesero-virtual.git
   cd mesero-virtual
   ```
2. Crear la base de datos ejecutando `backend/database/schema.sql` y después `backend/database/seed.sql` (4 restaurantes y 11 productos). Si se vuelve a ejecutar `seed.sql`, hay que vaciar las tablas antes.
3. Copiar `backend/.env.example` a `backend/.env` y completar los datos de MySQL.
4. Iniciar el servidor:
   ```
   cd backend
   npm install
   npm start
   ```
   Debe mostrar: `Mesero Virtual API escuchando en http://localhost:3000`.
5. Comprobar en el navegador que `http://localhost:3000/api/restaurantes` devuelve la lista de restaurantes.

### 6.2 Instalar el APK

1. Descargar `app-debug.apk` desde el release **v2.1-movil** del repositorio.
2. Iniciar un emulador de Android.
3. Arrastrar el APK sobre la ventana del emulador. También funciona por línea de comandos:
   ```
   adb install app-debug.apk
   ```
4. Con el backend encendido, abrir la app **Mesero Virtual**.

El APK viene configurado con `http://10.0.2.2:3000/api`. En el emulador, `10.0.2.2` apunta al `localhost` del computador, así que no hay que cambiar nada.

> Si se abre el APK con doble clic en Windows, puede abrirse con otro programa asociado a `.apk` (por ejemplo BlueStacks). Hay que instalarlo en el emulador de Android Studio.

### 6.3 Compilar el APK desde el código

1. Abrir la carpeta `mobile/` en Android Studio y esperar la sincronización de Gradle.
2. Menú **Build → Build APK(s)**.
3. El archivo queda en `mobile/app/build/outputs/apk/debug/app-debug.apk`.

## 7. Uso en teléfono físico (opcional)

La URL queda fija dentro del APK, así que para un teléfono hay que compilar una versión propia:

1. Averiguar la IP del computador con `ipconfig` (campo *Dirección IPv4* del Wi-Fi).
2. En `ApiClient.java`, cambiar `BASE_URL` por `http://<IP-del-computador>:3000/api`.
3. Permitir el puerto 3000 en el firewall de Windows (PowerShell como administrador):
   ```
   New-NetFirewallRule -DisplayName "Mesero Virtual API 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow
   ```
4. Conectar el teléfono a la misma red Wi-Fi, compilar e instalar el APK.

Esta variante no fue verificada en un dispositivo físico: las pruebas se hicieron solo en emulador.

## 8. Pruebas realizadas (emulador, API 37)

| # | Prueba | Resultado esperado | Estado |
|---|---|---|---|
| 1 | Carga inicial | Spinner con restaurantes y lista de productos | Aprobada |
| 2 | Buscar `burger` | Solo las hamburguesas | Aprobada |
| 3 | Buscar `zzzz` | Mensaje "No se encontraron productos." | Aprobada |
| 4 | Escribir `<` y buscar | Error del símbolo, no hay petición | Aprobada |
| 5 | Texto de más de 30 caracteres | Error de longitud, no hay petición | Aprobada |
| 6 | Backend apagado, luego encendido | Mensaje de error con *Reintentar*; al reintentar vuelve a cargar | Aprobada |
| 7 | Detalle de un producto disponible | Datos completos y "Disponible" en verde | Aprobada |
| 8 | Detalle de un producto no disponible | "No disponible" en rojo y "Sin alérgenos" | Aprobada |
| 9 | Instalar el APK en el emulador | La app carga logo, restaurantes y productos | Aprobada |

## 9. Errores y ajustes

| Problema | Causa | Solución |
|---|---|---|
| La app mostraba "No se pudo conectar con el servidor" aunque el backend respondía en el navegador del emulador (`SocketTimeoutException` hacia `10.0.2.2:3000`) | Con `targetSdk = 37` la app no lograba la conexión. Se descartaron backend, firewall y proxy. Es una causa inferida por el resultado de la prueba, no confirmada en la documentación de Android. | Bajar `targetSdk` a 36. |
| Error "Cannot resolve symbol 'Intent'" | Faltaba `import android.content.Intent;` en `MainActivity` | Agregar el import. |
| Error "Cannot resolve symbol '@drawable/logo_mesero'" | El logo se había copiado a `res/` y no a `res/drawable/` | Moverlo a `res/drawable/`. |

## 10. Capturas y video

- Capturas de las pruebas: ver el PDF de la evidencia.
- Video demostrativo (máx. 5 minutos): https://drive.google.com/file/d/1SDvyNSlb-LjJgmXjrK9zWUyLe8dSVQZ9/view?usp=sharing

## 11. Equipo

- Nixon Chavez Chasoy
- Youler Córdoba Martínez

Programa de formación: Análisis y Desarrollo de Software (SENA), ficha 3235886.
Instructora: Carolina Forero.
