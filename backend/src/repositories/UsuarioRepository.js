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
}