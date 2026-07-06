import cookie from 'cookie';
import jwt from 'jsonwebtoken';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { Server } from 'socket.io';
import helmet from 'helmet';
import mongoSanitize from 'express-mongo-sanitize';

dotenv.config();

const app = express();
// createServer allows us to attach both Express and Socket.io to the same port
const httpServer = createServer(app); 

// Global Middlewares
app.use(express.json());
app.use(helmet());
app.use(cookieParser());
app.use(mongoSanitize());
app.use(cors({
  origin: process.env.CLIENT_URL,
  credentials: true // Crucial: allows the browser to send the httpOnly cookie
}));
app.use(express.json({ limit: '10kb' })); // Prevent DOS by capping body size

// Setup Socket.io (We'll wire the auth here in Phase 2)
const io = new Server(httpServer, {
  cors: {
    origin: process.env.CLIENT_URL,
    credentials: true,
  }
});

// Basic Route for testing
app.get('/api/health', (req, res) => res.send('Server is healthy'));

// Database connection
mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log('Connected to MongoDB');
    httpServer.listen(process.env.PORT, () => {
      console.log(`Server running on port ${process.env.PORT}`);
    });
  })
  .catch((err) => console.error('MongoDB connection error:', err));
  io.use((socket, next) => {
  try {
    // Parse the cookies from the handshake headers
    const parsedCookies = cookie.parse(socket.handshake.headers.cookie || '');
    const token = parsedCookies.token;

    if (!token) {
      return next(new Error('Authentication error: Token missing'));
    }

    // Verify the JWT just like we do in Express routes
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Attach the decoded user payload to the socket instance
    socket.user = decoded; 
    next();
  } catch (error) {
    return next(new Error('Authentication error: Invalid token'));
  }
});
io.on('connection', (socket) => {
  // ... existing join-room and disconnect handlers ...

  // Relay WebRTC Offer
  socket.on('offer', (payload) => {
    // Send the offer directly to the specific user we want to call
    io.to(payload.targetSocketId).emit('offer', {
      sdp: payload.sdp,
      callerSocketId: socket.id,
    });
  });

  // Relay WebRTC Answer
  socket.on('answer', (payload) => {
    io.to(payload.targetSocketId).emit('answer', {
      sdp: payload.sdp,
      answererSocketId: socket.id,
    });
  });

  // Relay ICE Candidates (Network routing info)
  socket.on('ice-candidate', (payload) => {
    io.to(payload.targetSocketId).emit('ice-candidate', {
      candidate: payload.candidate,
      senderSocketId: socket.id,
    });
  });

  socket.on('screen-share-status', ({ roomId, isSharing }) => {
  // socket.to(roomId) broadcasts to everyone in the room except the sender
  socket.to(roomId).emit('peer-screen-share-status', {
    socketId: socket.id,
    isSharing
  });
});

// Relay drawing coordinates to everyone else in the room
  socket.on('draw-line', ({ roomId, x0, y0, x1, y1, color, width }) => {
    socket.to(roomId).emit('draw-line', { x0, y0, x1, y1, color, width });
  });

  // Relay the clear command
  socket.on('clear-whiteboard', async ({ roomId }) => {
    // Clear it in the DB
    await Room.findOneAndUpdate({ roomId }, { whiteboardSnapshot: '' });
    // Tell peers to clear their local UI
    socket.to(roomId).emit('clear-whiteboard');
  });

  // Fetch the current snapshot for late joiners
  socket.on('get-whiteboard', async ({ roomId }, callback) => {
    try {
      const room = await Room.findOne({ roomId });
      // Send the base64 string back to the requester
      callback(room?.whiteboardSnapshot || '');
    } catch (err) {
      console.error(err);
      callback('');
    }
  });

  // Save a snapshot of the board to MongoDB
  socket.on('save-whiteboard', async ({ roomId, snapshot }) => {
    try {
      await Room.findOneAndUpdate({ roomId }, { whiteboardSnapshot: snapshot });
    } catch (err) {
      console.error('Failed to save whiteboard state', err);
    }
  });
});

app.use((req, res, next) => {
  req.io = io;
  next();
});

socket.on('draw-line', (data) => {
    // 1. Validate payload exists
    if (!data || typeof data !== 'object') return;

    // 2. Destructure with default fallbacks to prevent undefined errors
    const { roomId, x0, y0, x1, y1, color, width } = data;

    // 3. Strict type checking - drop the message if it's garbage
    if (
      typeof roomId !== 'string' ||
      typeof x0 !== 'number' || typeof y0 !== 'number' ||
      typeof x1 !== 'number' || typeof y1 !== 'number' ||
      typeof color !== 'string' || typeof width !== 'number'
    ) {
      console.warn(`Invalid draw-line payload from socket ${socket.id}`);
      return; 
    }

    // 4. Sanitize strings (e.g., ensure color is a short hex/rgb string, not a script)
    if (color.length > 20) return;

    socket.to(roomId).emit('draw-line', { x0, y0, x1, y1, color, width });
  });

  app.use(cors({
  origin: process.env.CLIENT_URL, // e.g., 'https://your-app.vercel.app'
  credentials: true
}));