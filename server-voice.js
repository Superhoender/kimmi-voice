const express = require('express');
const http = require('http');
const socketIo = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: { origin: "*", methods: ["GET", "POST"] }
});

app.use(express.static('public'));

let users = new Map();
let rooms = {
  'all-staff': { name: 'All Staff', users: new Set(), activeSpeaker: null },
  'cashiers': { name: 'Cashiers', users: new Set(), activeSpeaker: null },
  'warehouse': { name: 'Warehouse', users: new Set(), activeSpeaker: null },
  'produce': { name: 'Produce', users: new Set(), activeSpeaker: null },
  'management': { name: 'Management', users: new Set(), activeSpeaker: null }
};

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  socket.on('join', (userData) => {
    users.set(socket.id, {
      id: socket.id,
      name: userData.name,
      currentRoom: 'all-staff'
    });
    
    socket.join('all-staff');
    rooms['all-staff'].users.add(socket.id);
    
    socket.emit('joined-room', {
      room: 'all-staff',
      roomName: 'All Staff',
      userCount: rooms['all-staff'].users.size
    });
    
    socket.to('all-staff').emit('user-joined', {
      userName: userData.name,
      userCount: rooms['all-staff'].users.size
    });
    
    console.log(`${userData.name} joined All Staff`);
  });

  socket.on('switch-room', (roomId) => {
    const user = users.get(socket.id);
    if (!user || !rooms[roomId]) return;
    
    const oldRoom = user.currentRoom;
    
    socket.leave(oldRoom);
    rooms[oldRoom].users.delete(socket.id);
    socket.to(oldRoom).emit('user-left', {
      userName: user.name,
      userCount: rooms[oldRoom].users.size
    });
    
    socket.join(roomId);
    rooms[roomId].users.add(socket.id);
    user.currentRoom = roomId;
    
    socket.emit('joined-room', {
      room: roomId,
      roomName: rooms[roomId].name,
      userCount: rooms[roomId].users.size
    });
    
    socket.to(roomId).emit('user-joined', {
      userName: user.name,
      userCount: rooms[roomId].users.size
    });
  });

  socket.on('ptt-start', () => {
    const user = users.get(socket.id);
    if (!user) return;
    
    const room = user.currentRoom;
    rooms[room].activeSpeaker = socket.id;
    
    io.to(room).emit('user-speaking', {
      userId: socket.id,
      userName: user.name,
      speaking: true
    });
  });

  socket.on('ptt-end', () => {
    const user = users.get(socket.id);
    if (!user) return;
    
    const room = user.currentRoom;
    rooms[room].activeSpeaker = null;
    
    io.to(room).emit('user-speaking', {
      userId: socket.id,
      userName: user.name,
      speaking: false
    });
  });

  socket.on('audio-stream', (audioData) => {
    const user = users.get(socket.id);
    if (!user) return;
    
    const room = user.currentRoom;
    if (rooms[room].activeSpeaker === socket.id) {
      socket.to(room).emit('audio-stream', {
        audioData: audioData,
        senderId: socket.id,
        senderName: user.name
      });
    }
  });

  socket.on('disconnect', () => {
    const user = users.get(socket.id);
    if (user) {
      const room = user.currentRoom;
      rooms[room].users.delete(socket.id);
      
      if (rooms[room].activeSpeaker === socket.id) {
        rooms[room].activeSpeaker = null;
      }
      
      socket.to(room).emit('user-left', {
        userName: user.name,
        userCount: rooms[room].users.size
      });
      
      users.delete(socket.id);
    }
  });
});

const PORT = 3001;
server.listen(PORT, () => {
  console.log(`🚀 KIMMI Voice Server running on port ${PORT}`);
  console.log(`📱 Access at: http://localhost:${PORT}`);
});