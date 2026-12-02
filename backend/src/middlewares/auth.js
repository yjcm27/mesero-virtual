import jwt from 'jsonwebtoken';

// Crea un token firmado con el secreto del .env
export function firmarToken(datos, expiraEn) {
  return jwt.sign(datos, process.env.JWT_SECRET, { expiresIn: expiraEn });
}

// Guardia 1: ¿trae un token válido? Si no, responde 401.
export function autenticar(req, res, next) {
  const [tipo, token] = (req.headers.authorization || '').split(' ');
  if (tipo !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Falta el token de autenticación.' });
  }
  try {
    req.auth = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Token inválido o vencido.' });
  }
}

// Guardia 2: ¿su rol está permitido? Si no, responde 403.
export function exigirRol(...rolesPermitidos) {
  return (req, res, next) => {
    if (!req.auth || !rolesPermitidos.includes(req.auth.rol)) {
      return res.status(403).json({ error: 'No tienes permiso para esta operación.' });
    }
    next();
  };
}

// Guardia 3: el personal solo toca datos de SU restaurante. Si no, responde 403.
export function mismoRestaurante(obtenerId) {
  return (req, res, next) => {
    if (Number(obtenerId(req)) !== req.auth.restauranteId) {
      return res.status(403).json({ error: 'Ese recurso pertenece a otro restaurante.' });
    }
    next();
  };
}