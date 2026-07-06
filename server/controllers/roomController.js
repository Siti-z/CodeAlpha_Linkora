import Room from '../models/Room.js';
import { v4 as uuidv4 } from 'uuid';

export const createRoom = async (req, res) => {
  try {
    const roomId = uuidv4();
    
    // req.user is populated by your requireAuth middleware from Phase 1
    const newRoom = await Room.create({
      roomId,
      host: req.user.userId 
    });

    res.status(201).json({ roomId: newRoom.roomId });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};