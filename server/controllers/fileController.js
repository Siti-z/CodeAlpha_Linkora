import File from '../models/File.js';

export const uploadFile = async (req, res) => {
  try {
    const { roomId } = req.body;
    
    // req.file is populated by Multer
    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    const newFile = await File.create({
      roomId,
      uploader: req.user.userId, // From requireAuth middleware
      originalName: req.file.originalname,
      fileUrl: req.file.path,
      fileType: req.file.mimetype,
      size: req.file.size
    });

    // Populate the uploader's name so the UI can say "User X shared a file"
    await newFile.populate('uploader', 'name email');

    // 📍 Real-time Notification
    // We broadcast to the specific room that a new file exists
    req.io.to(roomId).emit('new-file-shared', newFile);

    res.status(201).json(newFile);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const getRoomFiles = async (req, res) => {
  try {
    const { roomId } = req.params;
    const files = await File.find({ roomId })
      .populate('uploader', 'name')
      .sort({ createdAt: -1 }); // Newest first
      
    res.status(200).json(files);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};