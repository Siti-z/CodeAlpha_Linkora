io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id} (DB ID: ${socket.user.userId})`);

  socket.on('join-room', ({ roomId }) => {
    // 1. Join the in-memory Socket.io room
    socket.join(roomId);

    console.log(`Socket ${socket.id} joined room ${roomId}`);

    // 2. Notify everyone ELSE in the room that a new peer arrived
    // We send socket.id because WebRTC connections are mapped socket-to-socket
    socket.to(roomId).emit('user-connected', { 
      socketId: socket.id, 
      userId: socket.user.userId 
    });

    // 3. Handle disconnection cleanup
    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.id}`);
      // Notify the room so clients can tear down the WebRTC UI (remove their video element)
      socket.to(roomId).emit('user-disconnected', { socketId: socket.id });
    });
  });
});