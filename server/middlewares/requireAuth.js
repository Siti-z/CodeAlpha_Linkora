import jwt from 'jsonwebtoken';

export const requireAuth = (req, res, next) => {
  // Cookie-parser middleware makes this available
  const token = req.cookies.token; 

  if (!token) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded; // Attach user payload (userId) to request
    next();
  } catch (error) {
    return res.status(403).json({ message: 'Invalid or expired token' });
  }
};