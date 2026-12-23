import jwt from 'jsonwebtoken';

/**
 * Verifies the Bearer JWT token from the Authorization header.
 */
export function authenticateToken(req, res, next) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return res.status(500).json({ message: 'Server JWT configuration is missing' });
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  const token = authHeader.split(' ')[1];
  try {
    req.user = jwt.verify(token, secret);
    return next();
  } catch {
    return res.status(403).json({ message: 'Invalid or expired token' });
  }
}

/**
 * Restricts route access to users matching one of the allowed roles.
 */
export function authorizeRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Access denied' });
    }
    return next();
  };
}
