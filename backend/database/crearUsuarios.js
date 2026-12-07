import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';

const cuentas = [
  { rol: 'administrador', clave: process.env.ADMIN_PASSWORD_DEMO },
  { rol: 'cocina', clave: process.env.COCINA_PASSWORD_DEMO },
  { rol: 'mostrador', clave: process.env.MOSTRADOR_PASSWORD_DEMO },
];

for (const c of cuentas) {
  if (!c.clave || c.clave.length < 8) {
    console.error(`Falta la contraseña de ${c.rol} en el .env (mínimo 8 caracteres).`);
    process.exit(1);
  }
}

const db = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

const [restaurantes] = await db.query('SELECT id FROM restaurantes ORDER BY id');

for (const r of restaurantes) {
  for (const c of cuentas) {
    const usuario = `${c.rol}_r${r.id}`;
    const hash = await bcrypt.hash(c.clave, 10);
    await db.query(
      `INSERT INTO usuarios (restaurante_id, usuario, password_hash, rol)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash)`,
      [r.id, usuario, hash, c.rol]
    );
    console.log(`Listo: ${usuario}`);
  }
}

await db.end();