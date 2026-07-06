import User from '../models/User.js';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

export const register = async (req, res) => {
  try {
    const { email, password, name } = req.body;
    
    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ message: 'User exists' });

    const user = await User.create({ email, password, name });
    
    res.status(201).json({ message: 'User created successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });
    
    // bcrypt.compare safely prevents timing attacks
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Create the JWT
    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, {
      expiresIn: '7d'
    });

    // Deliver via httpOnly cookie
    res.cookie('token', token, {
      httpOnly: true, // Prevents JavaScript (XSS) from reading the cookie
      secure: process.env.NODE_ENV === 'production', // HTTPS only in prod
      sameSite: 'strict', // Prevents CSRF attacks
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    res.json({ user: { id: user._id, name: user.name, email: user.email } });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }

  res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production', // MUST be true in production (HTTPS)
      sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'strict', // 'none' allows cross-domain cookies
      maxAge: 7 * 24 * 60 * 60 * 1000
    });
};