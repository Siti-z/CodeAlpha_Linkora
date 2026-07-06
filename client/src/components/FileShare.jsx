import { useState, useEffect, useRef } from 'react';
import { useSocket } from '../contexts/SocketContext';
import axios from 'axios';

export default function FileShare({ roomId }) {
  const socket = useSocket();
  const fileInputRef = useRef();
  
  const [files, setFiles] = useState([]);
  const [isUploading, setIsUploading] = useState(false);

  // 1. Fetch existing files when joining the room
  useEffect(() => {
    const fetchFiles = async () => {
      try {
        const response = await axios.get(
          `${import.meta.env.VITE_SERVER_URL || 'http://localhost:5000'}/api/files/${roomId}`,
          { withCredentials: true }
        );
        setFiles(response.data);
      } catch (error) {
        console.error("Failed to fetch files", error);
      }
    };
    fetchFiles();
  }, [roomId]);

  // 2. Listen for real-time file uploads from peers
  useEffect(() => {
    if (!socket) return;

    socket.on('new-file-shared', (newFile) => {
      // Add the new file to the top of the list
      setFiles((prev) => [newFile, ...prev]);
    });

    return () => socket.off('new-file-shared');
  }, [socket]);

  // 3. Handle local file upload
  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Optional client-side validation
    if (file.size > 10 * 1024 * 1024) {
      alert("File is too large. Max size is 10MB.");
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('roomId', roomId);

    setIsUploading(true);
    try {
      // Send via HTTP POST
      const response = await axios.post(
        `${import.meta.env.VITE_SERVER_URL || 'http://localhost:5000'}/api/files/upload`,
        formData,
        { 
          withCredentials: true,
          headers: { 'Content-Type': 'multipart/form-data' }
        }
      );
      
      // We don't need to manually update state here because the Express controller 
      // will emit 'new-file-shared', which our socket listener (Step 2) will catch!
      
    } catch (error) {
      console.error("Upload failed", error);
      alert("Upload failed.");
    } finally {
      setIsUploading(false);
      // Reset the input
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="bg-gray-900 rounded-xl border border-gray-700 p-4 h-full flex flex-col">
      <h3 className="text-white font-semibold mb-4 text-lg">Shared Files</h3>
      
      <div className="flex-1 overflow-y-auto space-y-3 pr-2 mb-4">
        {files.length === 0 ? (
          <p className="text-gray-500 text-sm text-center italic mt-10">No files shared yet.</p>
        ) : (
          files.map(file => (
            <div key={file._id} className="bg-gray-800 p-3 rounded-lg border border-gray-700 flex justify-between items-center">
              <div className="truncate pr-4">
                <p className="text-sm font-medium text-blue-400 truncate">{file.originalName}</p>
                <p className="text-xs text-gray-500 mt-1">
                  Shared by {file.uploader?.name || 'Unknown'} • {(file.size / 1024 / 1024).toFixed(2)} MB
                </p>
              </div>
              <a 
                href={file.fileUrl} 
                target="_blank" 
                rel="noopener noreferrer"
                className="bg-gray-700 hover:bg-gray-600 text-white p-2 rounded transition shrink-0"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                </svg>
              </a>
            </div>
          ))
        )}
      </div>

      <div className="pt-3 border-t border-gray-700">
        <input 
          type="file" 
          ref={fileInputRef}
          onChange={handleFileUpload} 
          className="hidden" 
          id="file-upload"
        />
        <label 
          htmlFor="file-upload" 
          className={`w-full flex justify-center items-center py-2 px-4 border border-transparent shadow-sm text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 cursor-pointer transition ${isUploading ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          {isUploading ? 'Uploading...' : 'Upload File'}
        </label>
      </div>
    </div>
  );
}