const jwt = require('jsonwebtoken');
const pool = require('../db/pool');
require('dotenv').config();

// Map of userId -> socket.id
const onlineUsers = new Map();

function initSocket(io) {
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Authentication required.'));
    jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
      if (err) return next(new Error('Invalid or expired token.'));
      socket.userId = decoded.userId;
      next();
    });
  });

  io.on('connection', async (socket) => {
    const userId = socket.userId;
    onlineUsers.set(userId, socket.id);

    try {
      const userResult = await pool.query('SELECT couple_id, name FROM users WHERE id = $1', [userId]);
      const couple_id = userResult.rows[0]?.couple_id;

      await pool.query('UPDATE users SET is_online = TRUE WHERE id = $1', [userId]);

      if (couple_id) {
        socket.join(`couple:${couple_id}`);
        socket.to(`couple:${couple_id}`).emit('partner:online', { userId });
      }
    } catch (err) {
      console.error('Socket connection setup error:', err);
    }

    // LOCATION UPDATE
    socket.on('location:update', async ({ lat, lng }) => {
      try {
        if (typeof lat !== 'number' || typeof lng !== 'number') return;

        await pool.query(
          'UPDATE users SET lat = $1, lng = $2, location_updated_at = NOW() WHERE id = $3',
          [lat, lng, userId]
        );

        const userResult = await pool.query('SELECT couple_id FROM users WHERE id = $1', [userId]);
        const couple_id = userResult.rows[0]?.couple_id;

        if (couple_id) {
          socket.to(`couple:${couple_id}`).emit('partner:location', {
            userId,
            lat,
            lng,
            updatedAt: new Date().toISOString()
          });
        }
      } catch (err) {
        console.error('Location update socket error:', err);
      }
    });

    // CHAT MESSAGE
    socket.on('chat:message', async ({ message }) => {
      try {
        if (!message || !message.trim()) return;
        const trimmed = message.trim().slice(0, 2000);

        const userResult = await pool.query('SELECT couple_id FROM users WHERE id = $1', [userId]);
        const couple_id = userResult.rows[0]?.couple_id;
        if (!couple_id) {
          socket.emit('chat:error', { error: 'You need to connect with your partner first.' });
          return;
        }

        const insertResult = await pool.query(
          `INSERT INTO messages (couple_id, sender_id, message) VALUES ($1, $2, $3)
           RETURNING id, sender_id, message, created_at`,
          [couple_id, userId, trimmed]
        );

        const savedMessage = insertResult.rows[0];

        io.to(`couple:${couple_id}`).emit('chat:message', savedMessage);
      } catch (err) {
        console.error('Chat message socket error:', err);
        socket.emit('chat:error', { error: 'Failed to send message.' });
      }
    });

    // TYPING INDICATOR
    socket.on('chat:typing', async ({ isTyping }) => {
      try {
        const userResult = await pool.query('SELECT couple_id FROM users WHERE id = $1', [userId]);
        const couple_id = userResult.rows[0]?.couple_id;
        if (couple_id) {
          socket.to(`couple:${couple_id}`).emit('chat:typing', { userId, isTyping });
        }
      } catch (err) {
        console.error('Typing indicator error:', err);
      }
    });

    // PARTNER CONNECTED LIVE (after entering invite code, refresh both clients)
    socket.on('couple:refresh', async () => {
      try {
        const userResult = await pool.query('SELECT couple_id FROM users WHERE id = $1', [userId]);
        const couple_id = userResult.rows[0]?.couple_id;
        if (couple_id) {
          socket.join(`couple:${couple_id}`);
          io.to(`couple:${couple_id}`).emit('couple:connected');
        }
      } catch (err) {
        console.error('Couple refresh error:', err);
      }
    });

    // DISCONNECT
    socket.on('disconnect', async () => {
      onlineUsers.delete(userId);
      try {
        await pool.query('UPDATE users SET is_online = FALSE WHERE id = $1', [userId]);
        const userResult = await pool.query('SELECT couple_id FROM users WHERE id = $1', [userId]);
        const couple_id = userResult.rows[0]?.couple_id;
        if (couple_id) {
          socket.to(`couple:${couple_id}`).emit('partner:offline', { userId });
        }
      } catch (err) {
        console.error('Socket disconnect error:', err);
      }
    });
  });
}

module.exports = initSocket;
