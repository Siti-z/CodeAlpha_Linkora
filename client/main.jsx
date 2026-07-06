import { SocketProvider } from './contexts/SocketContext';

// Inside your main render tree:
<AuthProvider>
  <SocketProvider>
    <App />
  </SocketProvider>
</AuthProvider>