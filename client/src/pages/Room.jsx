import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useSocket } from '../contexts/SocketContext';
import { useEffect, useRef, useState } from 'react';
import Whiteboard from '../components/Whiteboard';

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    {
      urls: 'turn:global.turn.tls.metered.ca:443?transport=tcp', // Example URL from Metered
      username: '322c7921648eb9ac8aade8c8',
      credential: 'GuBPwO+Xp2p2FX5K',
    }
  ],
};

export default function Room() {
  const { roomId } = useParams();
  const socket = useSocket();
  
  const [localStream, setLocalStream] = useState(null);
  const [remotePeers, setRemotePeers] = useState([]);
  
  // Screen sharing state and refs
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const screenStreamRef = useRef(null);
  
  const localVideoRef = useRef();
  const peerConnections = useRef({});

  useEffect(() => {
    if (!socket) return;

    let currentStream = null;

    const initMediaAndJoin = async () => {
      try {
        currentStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        setLocalStream(currentStream);
        if (localVideoRef.current) localVideoRef.current.srcObject = currentStream;
        
        socket.emit('join-room', { roomId });
      } catch (err) {
        console.error('Failed to get local stream', err);
      }
      
    };

    initMediaAndJoin();

    // --- SIGNALING LISTENERS ---

    socket.on('user-connected', async ({ socketId }) => {
      console.log('New user joined:', socketId);
      const pc = createPeerConnection(socketId, currentStream);
      
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('offer', { targetSocketId: socketId, sdp: offer });
    });

    socket.on('offer', async ({ callerSocketId, sdp }) => {
      const pc = createPeerConnection(callerSocketId, currentStream);
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('answer', { targetSocketId: callerSocketId, sdp: answer });
    });

    socket.on('answer', async ({ answererSocketId, sdp }) => {
      const pc = peerConnections.current[answererSocketId];
      if (pc) {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      }
    });

    socket.on('ice-candidate', async ({ senderSocketId, candidate }) => {
      const pc = peerConnections.current[senderSocketId];
      if (pc) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(e => console.error(e));
      }
    });

    socket.on('user-disconnected', ({ socketId }) => {
      if (peerConnections.current[socketId]) {
        peerConnections.current[socketId].close();
        delete peerConnections.current[socketId];
      }
      setRemotePeers(prev => prev.filter(peer => peer.socketId !== socketId));
    });

    // Screen Share Status Listener
    socket.on('peer-screen-share-status', ({ socketId, isSharing }) => {
      setRemotePeers(prev => prev.map(peer => {
        if (peer.socketId === socketId) {
          return { ...peer, isSharingScreen: isSharing };
        }
        return peer;
      }));
    });

    return () => {
      socket.off('user-connected');
      socket.off('offer');
      socket.off('answer');
      socket.off('ice-candidate');
      socket.off('user-disconnected');
      socket.off('peer-screen-share-status'); 
      
      Object.values(peerConnections.current).forEach(pc => pc.close());
      currentStream?.getTracks().forEach(track => track.stop());
    };
  }, [socket, roomId]);

  // --- Screen Sharing Functions ---
  const toggleScreenShare = async () => {
    if (!isScreenSharing) {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        screenStreamRef.current = screenStream;
        const screenTrack = screenStream.getVideoTracks()[0];

        Object.values(peerConnections.current).forEach((pc) => {
          const videoSender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
          if (videoSender) videoSender.replaceTrack(screenTrack);
        });

        if (localVideoRef.current) localVideoRef.current.srcObject = screenStream;

        screenTrack.onended = () => stopScreenShare();
        setIsScreenSharing(true);
        socket.emit('screen-share-status', { roomId, isSharing: true });

      } catch (err) {
        console.error("Failed to share screen:", err);
      }
    } else {
      stopScreenShare();
    }
  };

  const stopScreenShare = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(track => track.stop());
      screenStreamRef.current = null;
    }

    const webcamTrack = localStream.getVideoTracks()[0];

    Object.values(peerConnections.current).forEach((pc) => {
      const videoSender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
      if (videoSender && webcamTrack) videoSender.replaceTrack(webcamTrack);
    });

    if (localVideoRef.current) localVideoRef.current.srcObject = localStream;
    
    setIsScreenSharing(false);
    socket.emit('screen-share-status', { roomId, isSharing: false });
  };

  const createPeerConnection = (targetSocketId, stream) => {
    const pc = new RTCPeerConnection(ICE_SERVERS);
    peerConnections.current[targetSocketId] = pc;

    stream.getTracks().forEach(track => pc.addTrack(track, stream));

    pc.ontrack = (event) => {
      setRemotePeers(prev => {
        if (prev.some(p => p.socketId === targetSocketId)) return prev;
        return [...prev, { socketId: targetSocketId, stream: event.streams[0], isSharingScreen: false }];
      });
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('ice-candidate', { targetSocketId, candidate: event.candidate });
      }
    };
    return pc;
  };

  return (
    <div className="p-4 h-screen bg-gray-950 flex flex-col gap-4">
      
      {/* Controls Bar with the Screen Share Button */}
      <div className="flex justify-center bg-gray-900 p-4 rounded-xl border border-gray-700">
        <button 
          onClick={toggleScreenShare}
          className={`px-4 py-2 rounded-md font-medium text-white transition ${
            isScreenSharing ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {isScreenSharing ? 'Stop Screen Share' : 'Share Screen'}
        </button>
      </div>

      {/* Dynamic Grid Layout */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 flex-1">
        
        {/* Local Video */}
        <div className="relative bg-gray-900 rounded-xl overflow-hidden border border-gray-700 h-full min-h-[300px]">
          <span className="absolute bottom-4 left-4 bg-black/70 text-white px-3 py-1 rounded-md z-10 text-sm">
            You {isScreenSharing && "(Sharing Screen)"}
          </span>
          <video 
            ref={localVideoRef} 
            autoPlay 
            muted 
            playsInline 
            className={`w-full h-full ${isScreenSharing ? 'object-contain' : 'object-cover transform scale-x-[-1]'}`} 
          />
        </div>

        {/* Remote Videos */}
        {remotePeers.map((peer) => (
          <VideoPlayer 
            key={peer.socketId} 
            stream={peer.stream} 
            socketId={peer.socketId} 
            isSharingScreen={peer.isSharingScreen} 
          />
        ))}

      </div>
      {/* 👉 NEW: Add the whiteboard at the bottom of the room UI */}
      <div className="mt-4">
         <Whiteboard roomId={roomId} />
      </div>
    </div>
  );
}

function VideoPlayer({ stream, socketId, isSharingScreen }) {
  const videoRef = useRef();

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <div className="relative bg-gray-800 rounded-xl overflow-hidden border border-gray-700">
      <span className="absolute bottom-4 left-4 bg-black/70 text-white px-3 py-1 rounded-md z-10 text-sm">
        {isSharingScreen ? `Screen: ${socketId.substring(0, 5)}` : `User: ${socketId.substring(0, 5)}`}
      </span>
      {isSharingScreen && (
        <div className="absolute top-4 right-4 bg-amber-500/90 text-black font-bold text-xs px-2 py-1 rounded shadow-lg z-10 animate-pulse">
          SCREEN SHARING
        </div>
      )}
      <video ref={videoRef} autoPlay playsInline className="w-full h-full object-contain bg-black" />
    </div>
  );
}

// Cleaned up VideoPlayer Component
function VideoPlayer({ stream, socketId, isSharingScreen }) {
  const videoRef = useRef();

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <div className="relative bg-gray-800 rounded-xl overflow-hidden border border-gray-700 h-full min-h-[300px]">
      <span className="absolute bottom-4 left-4 bg-black/70 text-white px-3 py-1 rounded-md z-10 text-sm">
        {isSharingScreen ? `Screen: ${socketId.substring(0, 6)}` : `User: ${socketId.substring(0, 6)}`}
      </span>
      
      {isSharingScreen && (
        <div className="absolute top-4 right-4 bg-amber-500/90 text-black font-bold text-xs px-2 py-1 rounded shadow-lg z-10 animate-pulse">
          SCREEN SHARING
        </div>
      )}
      
      <video 
        ref={videoRef} 
        autoPlay 
        playsInline 
        className={`w-full h-full bg-black ${isSharingScreen ? 'object-contain' : 'object-cover'}`} 
      />
    </div>
  );
}