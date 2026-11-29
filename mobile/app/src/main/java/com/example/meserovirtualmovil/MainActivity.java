package com.example.meserovirtualmovil;

import android.content.Intent;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.KeyEvent;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ListView;
import android.widget.ProgressBar;
import android.widget.Spinner;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;

import java.text.NumberFormat;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class MainActivity extends AppCompatActivity {

    private static final int MAX_BUSQUEDA = 30;

    private Spinner spRestaurantes;
    private EditText etBuscar;
    private Button btnBuscar;
    private ListView lvProductos;
    private ProgressBar progreso;
    private View panelMensaje;
    private TextView tvMensaje;
    private Button btnReintentar;

    private final List<Restaurante> restaurantes = new ArrayList<>();
    private final List<Producto> productos = new ArrayList<>();
    private ProductoAdapter adaptador;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WindowCompat.enableEdgeToEdge(getWindow());
        setContentView(R.layout.activity_main);
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.main), (v, insets) -> {
            Insets systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            v.setPadding(systemBars.left, systemBars.top, systemBars.right, systemBars.bottom);
            return insets;
        });

        spRestaurantes = findViewById(R.id.spRestaurantes);
        etBuscar = findViewById(R.id.etBuscar);
        btnBuscar = findViewById(R.id.btnBuscar);
        lvProductos = findViewById(R.id.lvProductos);
        progreso = findViewById(R.id.progreso);
        panelMensaje = findViewById(R.id.panelMensaje);
        tvMensaje = findViewById(R.id.tvMensaje);
        btnReintentar = findViewById(R.id.btnReintentar);

        adaptador = new ProductoAdapter();
        lvProductos.setAdapter(adaptador);

        lvProductos.setOnItemClickListener((parent, view, position, id) -> {
            Intent intent = new Intent(MainActivity.this, DetalleActivity.class);
            intent.putExtra(DetalleActivity.EXTRA_PRODUCTO, productos.get(position));
            startActivity(intent);
        });

        btnBuscar.setOnClickListener(v -> buscar());
        btnReintentar.setOnClickListener(v -> cargarRestaurantes());
        etBuscar.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_SEARCH
                    || (event != null && event.getKeyCode() == KeyEvent.KEYCODE_ENTER)) {
                buscar();
                return true;
            }
            return false;
        });

        cargarRestaurantes();
    }

    // ---------- Restaurantes ----------

    private void cargarRestaurantes() {
        mostrarCargando();
        ApiClient.getRestaurantes(new ApiClient.Callback<List<Restaurante>>() {
            @Override
            public void onSuccess(List<Restaurante> resultado) {
                restaurantes.clear();
                restaurantes.addAll(resultado);
                if (restaurantes.isEmpty()) {
                    mostrarMensaje(getString(R.string.sin_productos), false);
                    return;
                }
                ArrayAdapter<Restaurante> adSpinner = new ArrayAdapter<>(
                        MainActivity.this, android.R.layout.simple_spinner_item, restaurantes);
                adSpinner.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
                spRestaurantes.setAdapter(adSpinner);
                spRestaurantes.setOnItemSelectedListener(
                        new AdapterView.OnItemSelectedListener() {
                            @Override
                            public void onItemSelected(AdapterView<?> parent,
                                                       View view, int position, long id) {
                                cargarProductos(restaurantes.get(position).id, textoBusqueda());
                            }

                            @Override
                            public void onNothingSelected(AdapterView<?> parent) {
                            }
                        });
            }

            @Override
            public void onError(String mensaje) {
                mostrarMensaje(mensaje, true);
            }
        });
    }

    // ---------- Búsqueda con validación ----------

    private String textoBusqueda() {
        return etBuscar.getText().toString().trim();
    }

    private void buscar() {
        String q = textoBusqueda();
        if (q.length() > MAX_BUSQUEDA) {
            etBuscar.setError(getString(R.string.error_busqueda_larga));
            return;
        }
        if (q.contains("<") || q.contains(">")) {
            etBuscar.setError(getString(R.string.error_busqueda_simbolos));
            return;
        }
        etBuscar.setError(null);
        if (restaurantes.isEmpty()) {
            cargarRestaurantes();
            return;
        }
        int pos = spRestaurantes.getSelectedItemPosition();
        if (pos < 0) {
            return;
        }
        cargarProductos(restaurantes.get(pos).id, q);
    }

    // ---------- Productos ----------

    private void cargarProductos(int restauranteId, String q) {
        mostrarCargando();
        ApiClient.getProductos(restauranteId, q, new ApiClient.Callback<List<Producto>>() {
            @Override
            public void onSuccess(List<Producto> resultado) {
                productos.clear();
                productos.addAll(resultado);
                adaptador.notifyDataSetChanged();
                if (productos.isEmpty()) {
                    mostrarMensaje(getString(R.string.sin_productos), false);
                } else {
                    mostrarLista();
                }
            }

            @Override
            public void onError(String mensaje) {
                mostrarMensaje(mensaje, true);
            }
        });
    }

    // ---------- Estados de pantalla ----------

    private void mostrarCargando() {
        progreso.setVisibility(View.VISIBLE);
        panelMensaje.setVisibility(View.GONE);
        lvProductos.setVisibility(View.GONE);
    }

    private void mostrarLista() {
        progreso.setVisibility(View.GONE);
        panelMensaje.setVisibility(View.GONE);
        lvProductos.setVisibility(View.VISIBLE);
    }

    private void mostrarMensaje(String texto, boolean conReintento) {
        progreso.setVisibility(View.GONE);
        lvProductos.setVisibility(View.GONE);
        tvMensaje.setText(texto);
        btnReintentar.setVisibility(conReintento ? View.VISIBLE : View.GONE);
        panelMensaje.setVisibility(View.VISIBLE);
    }

    // ---------- Adaptador de la lista ----------

    private class ProductoAdapter extends ArrayAdapter<Producto> {
        ProductoAdapter() {
            super(MainActivity.this, 0, productos);
        }

        @NonNull
        @Override
        public View getView(int position, @Nullable View convertView, @NonNull ViewGroup parent) {
            View fila = convertView;
            if (fila == null) {
                fila = LayoutInflater.from(getContext())
                        .inflate(R.layout.item_producto, parent, false);
            }
            Producto p = getItem(position);
            if (p == null) {
                return fila;
            }

            String inicial = p.nombre.isEmpty() ? "?" : p.nombre.substring(0, 1).toUpperCase();
            ((TextView) fila.findViewById(R.id.tvInicial)).setText(inicial);
            ((TextView) fila.findViewById(R.id.tvNombre)).setText(p.nombre);
            ((TextView) fila.findViewById(R.id.tvDescripcion)).setText(p.descripcion);

            NumberFormat formato = NumberFormat.getInstance(new Locale("es", "CO"));
            ((TextView) fila.findViewById(R.id.tvPrecio)).setText("$ " + formato.format(p.precio));

            String alergenos = p.alergenos.isEmpty()
                    ? "Sin alérgenos"
                    : "⚠ " + TextUtils.join(" · ", p.alergenos);
            ((TextView) fila.findViewById(R.id.tvAlergenos)).setText(alergenos);

            fila.findViewById(R.id.tvAgotado)
                    .setVisibility(p.disponible ? View.GONE : View.VISIBLE);
            return fila;
        }
    }
}