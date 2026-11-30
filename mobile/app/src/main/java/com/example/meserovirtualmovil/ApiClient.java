package com.example.meserovirtualmovil;

import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import org.json.JSONArray;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class ApiClient {

    private static final String TAG = "MeseroApi";

    // Emulador: 10.0.2.2 apunta al localhost del computador.
    // Teléfono físico: cambiar por la IP del computador, p. ej. "http://192.168.1.10:3000/api"
    public static final String BASE_URL = "http://10.0.2.2:3000/api";

    public interface Callback<T> {
        void onSuccess(T resultado);
        void onError(String mensaje);
    }

    private static final ExecutorService EJECUTOR = Executors.newFixedThreadPool(2);
    private static final Handler HILO_PRINCIPAL = new Handler(Looper.getMainLooper());

    // GET /api/restaurantes
    public static void getRestaurantes(Callback<List<Restaurante>> cb) {
        EJECUTOR.execute(() -> {
            try {
                String json = get(BASE_URL + "/restaurantes");
                JSONArray arr = new JSONArray(json);
                List<Restaurante> lista = new ArrayList<>();
                for (int i = 0; i < arr.length(); i++) {
                    lista.add(Restaurante.fromJson(arr.getJSONObject(i)));
                }
                HILO_PRINCIPAL.post(() -> cb.onSuccess(lista));
            } catch (Exception e) {
                Log.e(TAG, "Fallo en getRestaurantes", e);
                String msg = mensajeDe(e);
                HILO_PRINCIPAL.post(() -> cb.onError(msg));
            }
        });
    }

    // GET /api/productos?restauranteId=..&q=..
    public static void getProductos(int restauranteId, String q, Callback<List<Producto>> cb) {
        EJECUTOR.execute(() -> {
            try {
                String url = BASE_URL + "/productos?restauranteId=" + restauranteId;
                if (q != null && !q.isEmpty()) {
                    url += "&q=" + URLEncoder.encode(q, "UTF-8");
                }
                String json = get(url);
                JSONArray arr = new JSONArray(json);
                List<Producto> lista = new ArrayList<>();
                for (int i = 0; i < arr.length(); i++) {
                    lista.add(Producto.fromJson(arr.getJSONObject(i)));
                }
                HILO_PRINCIPAL.post(() -> cb.onSuccess(lista));
            } catch (Exception e) {
                Log.e(TAG, "Fallo en getProductos", e);
                String msg = mensajeDe(e);
                HILO_PRINCIPAL.post(() -> cb.onError(msg));
            }
        });
    }

    // Petición GET genérica: devuelve el cuerpo de la respuesta como texto.
    private static String get(String direccion) throws IOException {
        Log.d(TAG, "GET " + direccion);
        HttpURLConnection conn = (HttpURLConnection) new URL(direccion).openConnection(java.net.Proxy.NO_PROXY);
        try {
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);
            conn.setRequestProperty("Accept", "application/json");

            int codigo = conn.getResponseCode();
            Log.d(TAG, "Código de respuesta: " + codigo);
            if (codigo != 200) {
                throw new IOException("El servidor respondió con el código " + codigo);
            }

            StringBuilder sb = new StringBuilder();
            try (BufferedReader br = new BufferedReader(
                    new InputStreamReader(conn.getInputStream(), "UTF-8"))) {
                String linea;
                while ((linea = br.readLine()) != null) {
                    sb.append(linea);
                }
            }
            return sb.toString();
        } finally {
            conn.disconnect();
        }
    }

    private static String mensajeDe(Exception e) {
        if (e instanceof org.json.JSONException) {
            return "La respuesta del servidor no tiene el formato esperado.";
        }
        if (e.getMessage() != null && e.getMessage().startsWith("El servidor respondió")) {
            return e.getMessage();
        }
        return "No se pudo conectar con el servidor. Verifica que el backend esté encendido.";
    }
}