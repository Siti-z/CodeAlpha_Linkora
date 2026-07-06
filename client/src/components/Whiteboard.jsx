import { useEffect, useRef, useState } from 'react';
import { useSocket } from '../contexts/SocketContext';

export default function Whiteboard({ roomId }) {
  const socket = useSocket();
  const canvasRef = useRef(null);
  const contextRef = useRef(null);
  
  const [isDrawing, setIsDrawing] = useState(false);
  const [color, setColor] = useState('#ffffff');
  const [brushSize, setBrushSize] = useState(3);
  const [isEraser, setIsEraser] = useState(false);

  // Store current coordinates
  const current = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (!socket) return;

    const canvas = canvasRef.current;
    // Set a fixed internal resolution for the canvas
    canvas.width = 800;
    canvas.height = 600;

    const context = canvas.getContext('2d');
    context.lineCap = 'round';
    context.lineJoin = 'round';
    contextRef.current = context;

    // --- 1. Load initial state for late joiners ---
    socket.emit('get-whiteboard', { roomId }, (snapshot) => {
      if (snapshot) {
        const img = new Image();
        img.onload = () => context.drawImage(img, 0, 0);
        img.src = snapshot;
      } else {
        // Fill default background
        context.fillStyle = '#1f2937'; // gray-800
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
    });

    // --- 2. Listen for remote drawing events ---
    socket.on('draw-line', (data) => {
      drawLine(data.x0, data.y0, data.x1, data.y1, data.color, data.width, false);
    });

    socket.on('clear-whiteboard', () => {
      context.fillStyle = '#1f2937';
      context.fillRect(0, 0, canvas.width, canvas.height);
    });

    return () => {
      socket.off('draw-line');
      socket.off('clear-whiteboard');
    };
  }, [socket, roomId]);

  // Core drawing logic used by both local mouse and remote socket events
  const drawLine = (x0, y0, x1, y1, strokeColor, strokeWidth, emit) => {
    const context = contextRef.current;
    if (!context) return;

    context.beginPath();
    context.moveTo(x0, y0);
    context.lineTo(x1, y1);
    context.strokeStyle = strokeColor;
    context.lineWidth = strokeWidth;
    context.stroke();
    context.closePath();

    if (!emit) return; // If this came from a socket, don't echo it back

    // Normalize coordinates as percentages so it scales on different screen sizes
    const w = canvasRef.current.width;
    const h = canvasRef.current.height;

    socket.emit('draw-line', {
      roomId,
      x0: x0 / w,
      y0: y0 / h,
      x1: x1 / w,
      y1: y1 / h,
      color: strokeColor,
      width: strokeWidth
    });
  };

  // --- Mouse / Touch Event Handlers ---
  
  const getCoordinates = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    // Calculate scaling in case CSS resized the canvas
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY
    };
  };

  const onMouseDown = (e) => {
    setIsDrawing(true);
    const { x, y } = getCoordinates(e);
    current.current = { x, y };
  };

  const onMouseMove = (e) => {
    if (!isDrawing) return;
    const { x, y } = getCoordinates(e);
    
    const activeColor = isEraser ? '#1f2937' : color; // Match background if erasing
    const activeWidth = isEraser ? brushSize * 5 : brushSize;

    drawLine(current.current.x, current.current.y, x, y, activeColor, activeWidth, true);
    current.current = { x, y };
  };

  const onMouseUp = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    debouncedSave();
  };

  // --- Debounced DB Persistence ---
  
  const saveTimeout = useRef(null);
  const debouncedSave = () => {
    if (saveTimeout.current) clearTimeout(saveTimeout.current);
    
    // Wait 2 seconds after the user stops drawing before saving to DB
    saveTimeout.current = setTimeout(() => {
      const snapshot = canvasRef.current.toDataURL('image/png');
      socket.emit('save-whiteboard', { roomId, snapshot });
      console.log('Whiteboard state saved to DB');
    }, 2000);
  };

  const clearBoard = () => {
    const context = contextRef.current;
    context.fillStyle = '#1f2937';
    context.fillRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    socket.emit('clear-whiteboard', { roomId });
    debouncedSave();
  };

  return (
    <div className="flex flex-col bg-gray-900 rounded-xl overflow-hidden border border-gray-700">
      {/* Toolbar */}
      <div className="flex items-center gap-4 p-3 bg-gray-800 border-b border-gray-700">
        <input 
          type="color" 
          value={color} 
          onChange={(e) => { setColor(e.target.value); setIsEraser(false); }}
          className="w-8 h-8 cursor-pointer rounded bg-transparent border-0 p-0"
        />
        
        <input 
          type="range" 
          min="1" max="20" 
          value={brushSize} 
          onChange={(e) => setBrushSize(parseInt(e.target.value))}
          className="w-24"
        />
        
        <button 
          onClick={() => setIsEraser(!isEraser)}
          className={`px-3 py-1 rounded text-sm ${isEraser ? 'bg-indigo-600 text-white' : 'bg-gray-700 text-gray-300'}`}
        >
          Eraser
        </button>

        <button 
          onClick={clearBoard}
          className="px-3 py-1 rounded text-sm bg-red-900/50 text-red-400 hover:bg-red-800/50 ml-auto"
        >
          Clear Board
        </button>
      </div>

      {/* Canvas */}
      <canvas
        ref={canvasRef}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseOut={onMouseUp}
        className="w-full cursor-crosshair touch-none"
        style={{ aspectRatio: '4/3' }}
      />
    </div>
  );
}