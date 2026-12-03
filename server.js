const express = require('express');
const http = require('http');
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*", methods: ["GET", "POST"] } });

// Здесь храним историю всех линий
let allLines = [];

io.on('connection', (socket) => {
  console.log('Пользователь подключился:', socket.id);

  // Сразу отправляем новому пользователю всё, что уже нарисовано
  socket.emit('init', allLines);

  // Когда кто-то рисует, сохраняем и отправляем всем остальным
  socket.on('draw', (data) => {
    allLines.push(data);
    // Защита от переполнения памяти (храним последние 20000 линий)
    if (allLines.length > 20000) allLines.shift(); 
    socket.broadcast.emit('draw', data);
  });

  socket.on('disconnect', () => {
    console.log('Пользователь отключился');
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Сервер запущен на порту ${PORT}`);
});
