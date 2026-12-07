// CAPA DE ACCESO A DATOS: solo habla con la base de datos (SQL). No tiene reglas de negocio.
export class SesionRepository {
  constructor(pool) {
    this.pool = pool;
  }

  // Crea una sesión nueva y devuelve su número (el id lo asigna MySQL).
  async crear(mesa) {
    const [resultado] = await this.pool.execute(
      'INSERT INTO sesiones (mesa, creada_en) VALUES (?, ?)',
      [mesa, Date.now()]
    );
    return resultado.insertId;
  }
}