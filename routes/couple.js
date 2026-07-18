const express = require('express');
const pool = require('../db/pool');
const authMiddleware = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

// GET current user + partner (if connected) + couple info
router.get('/me', async (req, res) => {
  try {
    const userResult = await pool.query(
      'SELECT id, name, email, invite_code, avatar_color, couple_id, lat, lng, location_updated_at FROM users WHERE id = $1',
      [req.userId]
    );
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found.' });
    }
    const user = userResult.rows[0];

    let partner = null;
    let couple = null;

    if (user.couple_id) {
      const coupleResult = await pool.query('SELECT * FROM couples WHERE id = $1', [user.couple_id]);
      couple = coupleResult.rows[0];

      const partnerId = couple.user1_id === user.id ? couple.user2_id : couple.user1_id;
      const partnerResult = await pool.query(
        'SELECT id, name, email, avatar_color, lat, lng, location_updated_at, is_online FROM users WHERE id = $1',
        [partnerId]
      );
      partner = partnerResult.rows[0] || null;
    }

    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        inviteCode: user.invite_code,
        avatarColor: user.avatar_color,
        coupleId: user.couple_id,
        lat: user.lat,
        lng: user.lng,
        locationUpdatedAt: user.location_updated_at
      },
      partner,
      couple: couple ? {
        id: couple.id,
        anniversaryDate: couple.anniversary_date,
        coupleName: couple.couple_name
      } : null
    });
  } catch (err) {
    console.error('Get me error:', err);
    res.status(500).json({ error: 'Failed to load your profile.' });
  }
});

// CONNECT with partner using invite code
router.post('/connect', async (req, res) => {
  const client = await pool.connect();
  try {
    const { inviteCode } = req.body;
    if (!inviteCode) {
      return res.status(400).json({ error: 'Please enter an invite code.' });
    }

    await client.query('BEGIN');

    const meResult = await client.query('SELECT * FROM users WHERE id = $1', [req.userId]);
    const me = meResult.rows[0];

    if (me.couple_id) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'You are already connected with a partner.' });
    }

    const partnerResult = await client.query(
      'SELECT * FROM users WHERE invite_code = $1',
      [inviteCode.toUpperCase().trim()]
    );

    if (partnerResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Invalid invite code. Please check and try again.' });
    }

    const partner = partnerResult.rows[0];

    if (partner.id === me.id) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'You cannot connect with yourself!' });
    }

    if (partner.couple_id) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'This person is already connected with someone else.' });
    }

    const coupleResult = await client.query(
      `INSERT INTO couples (user1_id, user2_id) VALUES ($1, $2) RETURNING id`,
      [me.id, partner.id]
    );
    const coupleId = coupleResult.rows[0].id;

    await client.query('UPDATE users SET couple_id = $1 WHERE id IN ($2, $3)', [coupleId, me.id, partner.id]);

    await client.query('COMMIT');

    res.json({
      message: `You are now connected with ${partner.name}! 💕`,
      coupleId,
      partner: {
        id: partner.id,
        name: partner.name,
        avatarColor: partner.avatar_color
      }
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Connect error:', err);
    res.status(500).json({ error: 'Failed to connect with your partner.' });
  } finally {
    client.release();
  }
});

// SET / UPDATE anniversary date
router.post('/anniversary', async (req, res) => {
  try {
    const { anniversaryDate } = req.body;
    if (!anniversaryDate) {
      return res.status(400).json({ error: 'Please provide a date.' });
    }

    const userResult = await pool.query('SELECT couple_id FROM users WHERE id = $1', [req.userId]);
    const coupleId = userResult.rows[0]?.couple_id;
    if (!coupleId) {
      return res.status(400).json({ error: 'You need to connect with your partner first.' });
    }

    await pool.query('UPDATE couples SET anniversary_date = $1 WHERE id = $2', [anniversaryDate, coupleId]);
    res.json({ message: 'Anniversary date saved! 💖', anniversaryDate });
  } catch (err) {
    console.error('Anniversary error:', err);
    res.status(500).json({ error: 'Failed to save anniversary date.' });
  }
});

// UPDATE own location
router.post('/location', async (req, res) => {
  try {
    const { lat, lng } = req.body;
    if (lat === undefined || lng === undefined) {
      return res.status(400).json({ error: 'Latitude and longitude are required.' });
    }

    await pool.query(
      'UPDATE users SET lat = $1, lng = $2, location_updated_at = NOW() WHERE id = $3',
      [lat, lng, req.userId]
    );

    res.json({ message: 'Location updated.' });
  } catch (err) {
    console.error('Location update error:', err);
    res.status(500).json({ error: 'Failed to update location.' });
  }
});

// GET chat history
router.get('/messages', async (req, res) => {
  try {
    const userResult = await pool.query('SELECT couple_id FROM users WHERE id = $1', [req.userId]);
    const coupleId = userResult.rows[0]?.couple_id;
    if (!coupleId) {
      return res.json({ messages: [] });
    }

    const messagesResult = await pool.query(
      `SELECT id, sender_id, message, created_at FROM messages
       WHERE couple_id = $1 ORDER BY created_at ASC LIMIT 200`,
      [coupleId]
    );

    res.json({ messages: messagesResult.rows });
  } catch (err) {
    console.error('Get messages error:', err);
    res.status(500).json({ error: 'Failed to load messages.' });
  }
});

// DISCONNECT from partner
router.post('/disconnect', async (req, res) => {
  try {
    const userResult = await pool.query('SELECT couple_id FROM users WHERE id = $1', [req.userId]);
    const coupleId = userResult.rows[0]?.couple_id;
    if (!coupleId) {
      return res.status(400).json({ error: 'You are not connected with anyone.' });
    }
    await pool.query('UPDATE users SET couple_id = NULL WHERE couple_id = $1', [coupleId]);
    await pool.query('DELETE FROM couples WHERE id = $1', [coupleId]);
    res.json({ message: 'Disconnected from your partner.' });
  } catch (err) {
    console.error('Disconnect error:', err);
    res.status(500).json({ error: 'Failed to disconnect.' });
  }
});

module.exports = router;
