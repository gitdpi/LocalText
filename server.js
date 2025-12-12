const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const fs = require('fs');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// 设置静态文件目录
app.use(express.static(__dirname));

// 消息存储文件路径
const messagesFile = path.join(__dirname, 'messages.json');

// 读取历史消息
function readMessages() {
    try {
        if (fs.existsSync(messagesFile)) {
            const data = fs.readFileSync(messagesFile, 'utf8');
            return JSON.parse(data);
        }
        return [];
    } catch (error) {
        console.error('读取消息文件失败:', error);
        return [];
    }
}

// 保存消息到文件
function saveMessages(messages) {
    try {
        fs.writeFileSync(messagesFile, JSON.stringify(messages, null, 2), 'utf8');
    } catch (error) {
        console.error('保存消息到文件失败:', error);
    }
}

// 初始化历史消息
let messages = readMessages();

// 确保消息文件存在
if (messages.length === 0 && !fs.existsSync(messagesFile)) {
    saveMessages([]);
}

// 处理WebSocket连接
io.on('connection', (socket) => {
    console.log('新用户连接:', socket.id);
    
    // 发送历史消息给新连接的用户
    socket.emit('history', messages);
    
    // 接收新消息
    socket.on('message', (data) => {
        const newMessage = {
            id: Date.now(),
            content: data.content,
            timestamp: new Date().toLocaleString(),
            clientId: socket.id
        };
        
        // 添加到消息列表
        messages.push(newMessage);
        
        // 保存到文件
        saveMessages(messages);
        
        // 广播给所有用户
        io.emit('message', newMessage);
    });
    
    // 删除单条消息
    socket.on('deleteMessage', (data) => {
        // 只允许删除自己发送的消息
        messages = messages.filter(msg => !(msg.id === data.messageId && msg.clientId === socket.id));
        
        // 保存到文件
        saveMessages(messages);
        
        // 广播给所有用户
        io.emit('messageDeleted', { messageId: data.messageId });
    });
    
    // 清空所有消息
    socket.on('clearMessages', () => {
        // 清空消息列表
        messages = [];
        
        // 保存到文件
        saveMessages(messages);
        
        // 广播给所有用户
        io.emit('messagesCleared');
    });
    
    // 用户断开连接
    socket.on('disconnect', () => {
        console.log('用户断开连接:', socket.id);
    });
});

// 提供HTML页面
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// 启动服务器
const PORT = process.env.PORT || 1235;
server.listen(PORT, () => {
    console.log(`服务器已启动，访问地址: http://localhost:${PORT}`);
    console.log(`局域网内其他设备可以通过 http://${getLocalIP()}:${PORT} 访问`);
});

// 获取本地IP地址
function getLocalIP() {
    const interfaces = require('os').networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                return iface.address;
            }
        }
    }
    return '127.0.0.1';
}