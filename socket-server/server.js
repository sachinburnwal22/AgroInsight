const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean)
  : '*';

const app = express();
app.use(cors({ origin: allowedOrigins }));

// Health check endpoints
app.get('/', (req, res) => {
  res.send({ status: 'healthy', service: 'socket-server' });
});

app.get('/health', (req, res) => {
  res.send({ status: 'healthy', service: 'socket-server' });
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST']
  }
});

// In-memory store for rooms and players
// Format: { roomId: { socketId: { userId, username, x, z, rotationY, animation } } }
const rooms = {};

// Map to track which room a socket is in: { socketId: roomId }
const socketToRoom = {};

// Maps to track active user registrations for invite routing: { userId: socketId } and { socketId: userId }
const userToSocket = {};
const socketToUser = {};

io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  // Register user mapping
  socket.on('register_user', ({ userId, username }) => {
    console.log(`Registering user ${userId} (${username}) to socket ${socket.id}`);
    userToSocket[userId] = socket.id;
    socketToUser[socket.id] = userId;
  });

  // Relay invitation sent
  socket.on('send_invite', ({ inviteId, senderId, senderName, receiverId }) => {
    const receiverSocketId = userToSocket[receiverId];
    console.log(`Relaying invite from ${senderName} to user ${receiverId} (socket: ${receiverSocketId})`);
    if (receiverSocketId) {
      io.to(receiverSocketId).emit('invitation_received', {
        id: inviteId,
        sender_id: senderId,
        receiver_id: receiverId,
        status: 'pending',
        sender: {
          id: senderId,
          name: senderName
        }
      });
    }
  });

  // Relay invitation response
  socket.on('respond_invite', ({ inviteId, response, senderId, receiverId, receiverName, session }) => {
    const senderSocketId = userToSocket[senderId];
    console.log(`Relaying invite response (${response}) from B (${receiverId}) to A (${senderId}, socket: ${senderSocketId})`);
    if (senderSocketId) {
      if (response === 'accepted') {
        io.to(senderSocketId).emit('invitation_accepted_notify', { session });
      } else {
        io.to(senderSocketId).emit('invitation_rejected_notify', { senderName: receiverName });
      }
    }
  });

  // 1. Join a co-explore session
  socket.on('join_session', ({ roomId, userId, username }) => {
    console.log(`Player ${username} (${userId}) joining room: ${roomId}`);
    
    // Join socket.io room
    socket.join(roomId);
    
    // Track socket room association
    socketToRoom[socket.id] = roomId;
    
    // Initialize room if not exists
    if (!rooms[roomId]) {
      rooms[roomId] = {};
    }
    
    // Store local player state
    rooms[roomId][socket.id] = {
      socketId: socket.id,
      userId,
      username,
      x: 0,
      z: 18, // Default starting position in front of plaza
      rotationY: 0,
      animation: 'idle'
    };

    // Send existing players in this room to the newly joined player
    const existingPlayers = Object.values(rooms[roomId]).filter(p => p.socketId !== socket.id);
    socket.emit('current_players', existingPlayers);

    // Notify other players in the room
    socket.to(roomId).emit('player_joined', rooms[roomId][socket.id]);
  });

  // 2. Sync player position and rotation
  socket.on('player_move', ({ roomId, x, z, rotationY, animation }) => {
    if (rooms[roomId] && rooms[roomId][socket.id]) {
      rooms[roomId][socket.id].x = x;
      rooms[roomId][socket.id].z = z;
      rooms[roomId][socket.id].rotationY = rotationY;
      rooms[roomId][socket.id].animation = animation;

      // Broadcast position update to everyone else in the room
      socket.to(roomId).emit('player_moved', {
        socketId: socket.id,
        x,
        z,
        rotationY,
        animation
      });
    }
  });

  // 3. Relay text chat messages
  socket.on('chat_message', ({ roomId, senderId, senderName, message }) => {
    const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    io.to(roomId).emit('chat_message_received', {
      id: `${socket.id}_${Date.now()}`,
      senderId,
      senderName,
      message,
      timestamp
    });
  });

  // 4. Relay shop interaction notifications
  socket.on('interaction', ({ roomId, username, shopName }) => {
    socket.to(roomId).emit('player_interaction', {
      username,
      shopName
    });
  });

  // 5. Relay WebRTC signaling data
  socket.on('webrtc_signal', ({ roomId, targetId, signal, senderId }) => {
    if (targetId && targetId !== 'peer' && targetId !== 'lobby') {
      // Send signaling packet directly to the target socket
      io.to(targetId).emit('webrtc_signal', {
        signal,
        senderId
      });
    } else if (roomId) {
      // Fallback: broadcast signaling packet to everyone else in the room
      socket.to(roomId).emit('webrtc_signal', {
        signal,
        senderId: socket.id
      });
    }
  });

  // 6. Leave active session
  socket.on('leave_session', ({ roomId }) => {
    handleLeaveRoom(socket, roomId);
  });

  // 7. Handle Disconnect
  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
    const roomId = socketToRoom[socket.id];
    if (roomId) {
      handleLeaveRoom(socket, roomId);
    }
    const userId = socketToUser[socket.id];
    if (userId) {
      delete userToSocket[userId];
      delete socketToUser[socket.id];
    }
  });
});

function handleLeaveRoom(socket, roomId) {
  if (rooms[roomId] && rooms[roomId][socket.id]) {
    console.log(`Removing player ${rooms[roomId][socket.id].username} from room: ${roomId}`);
    
    // Notify other players
    socket.to(roomId).emit('player_left', { socketId: socket.id });
    
    // Remove from in-memory room store
    delete rooms[roomId][socket.id];
    
    // If room is empty, delete it
    if (Object.keys(rooms[roomId]).length === 0) {
      delete rooms[roomId];
    }
  }
  
  delete socketToRoom[socket.id];
  socket.leave(roomId);
}

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Multiplayer Socket Server running on port ${PORT}`);
});
