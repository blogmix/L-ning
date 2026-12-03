const express = require('express');
const http = require('http');
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*", methods: ["GET", "POST"] } });

let allLines = [];
let users = {}; 
let currentAnnouncement = "";

io.on('connection', (socket) => {
    users[socket.id] = { id: socket.id, name: "Гость", isAdmin: false, isBanned: false };
    
    socket.emit('init', { lines: allLines, announcement: currentAnnouncement });
    io.emit('update_users', Object.values(users));

    socket.on('join', (name) => {
        if (users[socket.id]) {
            users[socket.id].name = name;
            // Если зашел автор, даем админку автоматически
            if (name === 'BlogMix67') {
                users[socket.id].isAdmin = true;
                socket.emit('admin_authenticated');
            }
            io.emit('update_users', Object.values(users));
        }
    });

    // СЕКРЕТНАЯ АВТОРИЗАЦИЯ (если ввели код)
    socket.on('auth_admin', (code) => {
        if (code === 'BlogMix67' && users[socket.id]) {
            users[socket.id].isAdmin = true;
            socket.emit('admin_authenticated');
            io.emit('update_users', Object.values(users));
        }
    });

    socket.on('draw', (data) => {
        if (users[socket.id] && users[socket.id].isBanned) return; 
        allLines.push(data);
        if (allLines.length > 30000) allLines.shift();
        socket.broadcast.emit('draw', data);
    });

    socket.on('clear_canvas', () => {
        // Проверка прав на сервере
        if (!users[socket.id] || !users[socket.id].isAdmin) return;
        allLines = [];
        io.emit('canvas_cleared');
    });

    socket.on('announce', (text) => {
        if (!users[socket.id] || !users[socket.id].isAdmin) return;
        currentAnnouncement = text;
        io.emit('announcement', text);
    });

    socket.on('admin_action', (data) => {
        if (!users[socket.id] || !users[socket.id].isAdmin) return;

        const targetEntry = Object.values(users).find(u => u.name === data.targetName);
        if (!targetEntry) return;

        if (data.type === 'grant') {
            users[targetEntry.id].isAdmin = true;
            io.emit('update_users', Object.values(users));
            io.to(targetEntry.id).emit('you_are_admin');
        } 
        else if (data.type === 'ban') {
            users[targetEntry.id].isBanned = true;
            io.emit('update_users', Object.values(users));
            io.to(targetEntry.id).emit('you_are_banned');
        }
        else if (data.type === 'alert') {
            io.to(targetEntry.id).emit('custom_alert', data.text);
        }
    });

    socket.on('disconnect', () => {
        delete users[socket.id];
        io.emit('update_users', Object.values(users));
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on ${PORT}`));
