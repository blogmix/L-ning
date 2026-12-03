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
    users[socket.id] = { id: socket.id, name: "", isAdmin: false, isBanned: false, forcedName: false, x: 0, z: 0 };
    
    socket.emit('init', { lines: allLines, announcement: currentAnnouncement });
    io.emit('update_users', Object.values(users).filter(u => u.name !== ""));

    socket.on('join', (name) => {
        if (!name || name.trim() === "") return socket.emit('join_error', 'Введите имя!');
        
        // Если ник был принудительно изменен админом, не даем его сменить
        if (users[socket.id].forcedName) {
            return socket.emit('join_error', 'Ваш ник был изменен администратором. Вы не можете его сменить.');
        }

        const isTaken = Object.values(users).some(u => u.name.toLowerCase() === name.toLowerCase() && u.id !== socket.id);
        if (isTaken) return socket.emit('join_error', 'Это имя уже занято!');

        if (users[socket.id]) {
            users[socket.id].name = name;
            if (name === 'BlogMix67') users[socket.id].isAdmin = true;
            
            socket.emit('join_success');
            io.emit('update_users', Object.values(users).filter(u => u.name !== ""));
        }
    });

    socket.on('auth_admin', (code) => {
        if (code === 'BlogMix67' && users[socket.id]) {
            users[socket.id].isAdmin = true;
            socket.emit('admin_authenticated');
            io.emit('update_users', Object.values(users).filter(u => u.name !== ""));
        }
    });

    socket.on('move', (pos) => {
        if (users[socket.id]) {
            users[socket.id].x = pos.x;
            users[socket.id].z = pos.z;
            socket.broadcast.emit('update_users', Object.values(users).filter(u => u.name !== ""));
        }
    });

    socket.on('draw', (data) => {
        if (users[socket.id] && users[socket.id].isBanned) return; 
        allLines.push(data);
        if (allLines.length > 30000) allLines.shift();
        socket.broadcast.emit('draw', data);
    });

    socket.on('clear_canvas', () => {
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
            io.emit('update_users', Object.values(users).filter(u => u.name !== ""));
            io.to(targetEntry.id).emit('you_are_admin');
        } 
        else if (data.type === 'ban') {
            users[targetEntry.id].isBanned = true;
            io.emit('update_users', Object.values(users).filter(u => u.name !== ""));
            io.to(targetEntry.id).emit('you_are_banned');
        }
        else if (data.type === 'alert') {
            io.to(targetEntry.id).emit('custom_alert', data.text);
        }
        else if (data.type === 'rename') {
            users[targetEntry.id].name = data.newName;
            users[targetEntry.id].forcedName = true; // Блокируем смену ника
            io.emit('update_users', Object.values(users).filter(u => u.name !== ""));
            io.to(targetEntry.id).emit('name_forced', data.newName);
        }
    });

    socket.on('disconnect', () => {
        delete users[socket.id];
        io.emit('update_users', Object.values(users).filter(u => u.name !== ""));
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server running on ${PORT}`));
