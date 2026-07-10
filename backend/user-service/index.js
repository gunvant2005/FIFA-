/* =============================================
   AURA – User Management Service
   ============================================= */

const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 8002;

// Restrict CORS to local development and Vercel staging/production domains
app.use(cors({
    origin: function (origin, callback) {
        if (!origin) return callback(null, true);
        try {
            const hostname = new URL(origin).hostname;
            const isAllowed = hostname === 'localhost' || 
                              hostname === '127.0.0.1' || 
                              hostname.startsWith('192.168.') || 
                              hostname.startsWith('10.') || 
                              hostname.endsWith('.vercel.app');
            if (isAllowed) {
                callback(null, true);
            } else {
                callback(new Error('Not allowed by CORS'));
            }
        } catch (e) {
            callback(new Error('Invalid Origin'));
        }
    },
    credentials: true
}));

app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'wc-2026-aura-super-secret-key';
const DB_PATH = path.join(__dirname, '../../data/db.json');

function getDB() {
    try {
        return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    } catch (e) {
        console.error("Error reading database", e);
        return { users: [] };
    }
}

function saveDB(db) {
    try {
        fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
        return true;
    } catch (e) {
        console.error("Error writing database", e);
        return false;
    }
}

app.get('/health', (req, res) => {
    res.json({ service: 'user-service', status: 'UP', timestamp: new Date() });
});

app.post('/profile/update', (req, res) => {
    const { token, nickname, avatar, newPassword } = req.body;
    if (!token) return res.status(400).json({ success: false, message: 'Authentication token is required' });
    
    jwt.verify(token, JWT_SECRET, (err, decoded) => {
        if (err) return res.status(401).json({ success: false, message: 'Invalid or expired token' });
        
        const db = getDB();
        const user = db.users.find(u => u.username === decoded.username);
        if (!user) return res.status(404).json({ success: false, message: 'User not found' });
        
        // Apply updates
        if (nickname) user.nickname = nickname;
        if (avatar) user.avatar = avatar;
        if (newPassword) {
            user.password = bcrypt.hashSync(newPassword, 10);
        }
        
        if (saveDB(db)) {
            res.json({ 
                success: true, 
                message: 'Profile updated successfully', 
                nickname: user.nickname || user.username, 
                avatar: user.avatar || '⚽' 
            });
        } else {
            res.status(500).json({ success: false, message: 'Database save failure' });
        }
    });
});

app.listen(PORT, () => {
    console.log(`User Service running on port ${PORT}`);
});
