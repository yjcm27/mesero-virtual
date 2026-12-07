// CAPA DE ACCESO A DATOS: solo habla con la base de datos (SQL). No tiene reglas de negocio.
export class UsuarioRepository {
  constructor(pool) {
    this.pool = pool;
  }

  async buscarPorUsuario(usuario) {
    const [filas] = await this.pool.execute(
      'SELECT id, restaurante_id, usuario, password_hash, rol FROM usuarios WHERE usuario = ?',
      [usuario]
    );
    return filas.length > 0 ? filas[0] : null;
  }

  // Crea una cuenta y devuelve su id. La contraseña llega ya cifrada.
  async crear(restauranteId, usuario, passwordHash, rol) {
    const [resultado] = await this.pool.execute(
      'INSERT INTO usuarios (restaurante_id, usuario, password_hash, rol) VALUES (?, ?, ?, ?)',
      [restauranteId, usuario, passwordHash, rol]
    );
    return resultado.insertId;
  }

  // Lista las cuentas de un restaurante. Nunca devuelve el hash de la contraseña.
  async listarPorRestaurante(restauranteId) {
    const [filas] = await this.pool.execute(
      'SELECT id, usuario, rol FROM usuarios WHERE restaurante_id = ? ORDER BY id',
      [restauranteId]
    );
    return filas;
  }

    async buscarPorId(id) {
    const [filas] = await this.pool.execute(
      'SELECT id, restaurante_id, usuario, password_hash, rol FROM usuarios WHERE id = ?',
      [id]
    );
    return filas.length > 0 ? filas[0] : null;
  }

  async cambiarPassword(id, passwordHash) {
    await this.pool.execute('UPDATE usuarios SET password_hash = ? WHERE id = ?', [passwordHash, id]);
  }
}