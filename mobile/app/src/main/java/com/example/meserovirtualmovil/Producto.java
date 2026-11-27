package com.example.meserovirtualmovil;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;

public class Producto implements Serializable {
    public final int id;
    public final String nombre;
    public final String categoria;
    public final int precio;
    public final String descripcion;
    public final ArrayList<String> ingredientes;
    public final ArrayList<String> alergenos;
    public final boolean disponible;

    public Producto(int id, String nombre, String categoria, int precio, String descripcion,
                    ArrayList<String> ingredientes, ArrayList<String> alergenos, boolean disponible) {
        this.id = id;
        this.nombre = nombre;
        this.categoria = categoria;
        this.precio = precio;
        this.descripcion = descripcion;
        this.ingredientes = ingredientes;
        this.alergenos = alergenos;
        this.disponible = disponible;
    }

    // No se lee imagenUrl: puede traer una imagen enorme en base64.
    public static Producto fromJson(JSONObject o) throws JSONException {
        return new Producto(
                o.getInt("id"),
                o.getString("nombre"),
                o.optString("categoria", ""),
                o.optInt("precio", 0),
                o.optString("descripcion", ""),
                aLista(o.optJSONArray("ingredientes")),
                aLista(o.optJSONArray("alergenos")),
                o.optBoolean("disponible", false));
    }

    private static ArrayList<String> aLista(JSONArray arr) throws JSONException {
        ArrayList<String> lista = new ArrayList<>();
        if (arr != null) {
            for (int i = 0; i < arr.length(); i++) {
                lista.add(arr.getString(i));
            }
        }
        return lista;
    }
}