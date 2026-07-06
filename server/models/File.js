import mongoose from 'mongoose';

const fileSchema = new mongoose.Schema({
  roomId: { type: String, required: true },
  uploader: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  originalName: { type: String, required: true },
  fileUrl: { type: String, required: true },
  fileType: { type: String }, // e.g., 'application/pdf', 'image/png'
  size: { type: Number } // in bytes
}, { timestamps: true });

export default mongoose.model('File', fileSchema);