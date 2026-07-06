import mongoose from 'mongoose';

const roomSchema = new mongoose.Schema({
  roomId: { type: String, required: true, unique: true },
  host: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  isActive: { type: Boolean, default: true },
  // Store the canvas as a Base64 encoded PNG string
  whiteboardSnapshot: { type: String, default: '' } 
}, { timestamps: true });

export default mongoose.model('Room', roomSchema);