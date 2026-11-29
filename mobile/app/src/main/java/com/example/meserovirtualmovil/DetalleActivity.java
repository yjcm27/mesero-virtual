package com.example.meserovirtualmovil;

import android.os.Bundle;
import android.text.TextUtils;
import android.widget.Button;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;

import java.text.NumberFormat;
import java.util.Locale;

public class DetalleActivity extends AppCompatActivity {

    public static final String EXTRA_PRODUCTO = "producto";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        WindowCompat.enableEdgeToEdge(getWindow());
        setContentView(R.layout.activity_detalle);
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.detalleRaiz), (v, insets) -> {
            Insets systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            v.setPadding(systemBars.left, systemBars.top, systemBars.right, systemBars.bottom);
            return insets;
        });

        Producto p = (Producto) getIntent().getSerializableExtra(EXTRA_PRODUCTO);
        if (p == null) {
            finish();
            return;
        }

        ((TextView) findViewById(R.id.tvDetNombre)).setText(p.nombre);
        ((TextView) findViewById(R.id.tvDetCategoria)).setText(p.categoria);

        NumberFormat formato = NumberFormat.getInstance(new Locale("es", "CO"));
        ((TextView) findViewById(R.id.tvDetPrecio)).setText("$ " + formato.format(p.precio));

        TextView disp = findViewById(R.id.tvDetDisponible);
        disp.setText(p.disponible ? getString(R.string.disponible) : getString(R.string.no_disponible));
        disp.setTextColor(ContextCompat.getColor(this, p.disponible ? R.color.ok : R.color.red));

        ((TextView) findViewById(R.id.tvDetDescripcion)).setText(p.descripcion);

        ((TextView) findViewById(R.id.tvDetIngredientes)).setText(
                p.ingredientes.isEmpty() ? "—" : TextUtils.join(", ", p.ingredientes));

        ((TextView) findViewById(R.id.tvDetAlergenos)).setText(
                p.alergenos.isEmpty() ? "Sin alérgenos" : TextUtils.join(", ", p.alergenos));

        Button volver = findViewById(R.id.btnVolver);
        volver.setOnClickListener(v -> finish());
    }
}