package com.example.meserovirtualmovil;

import org.json.JSONException;
import org.json.JSONObject;

public class Restaurante {
    public final int id;
    public final String nombre;
    public final String categoria;
    public final String local;
    public final int tiempoPrepMin;

    public Restaurante(int id, String nombre, String categoria, String local, int tiempoPrepMin) {
        this.id = id;
        this.nombre = nombre;
        this.categoria = categoria;
        this.local = local;
        this.tiempoPrepMin = tiempoPrepMin;
    }

    public static Restaurante fromJson(JSONObject o) throws JSONException {
        return new Restaurante(
                o.getInt("id"),
                o.getString("nombre"),
                o.optString("categoria", ""),
                o.optString("local", ""),
                o.optInt("tiempoPrepMin", 0));
    }

    // El Spinner muestra este texto
    @Override
    public String toString() {
        return nombre;
    }
}