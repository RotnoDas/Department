const express = require('express');
const { getCollections } = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { resolveCallerAuthority, noStore } = require('../middleware/roles');

const router = express.Router();
router.use(noStore);

// Minimal public registration status lookup (returns NO PII)
router.get('/status/:email', async (req, res) => {
  try {
    const email = decodeURIComponent(String(req.params.email || '')).trim().toLowerCase();
    if (!email) return res.status(400).json({ error: 'Email is required' });
    const { users, students, teachers } = getCollections();
    const user = await users.findOne(
      { email: { $in: [email, String(req.params.email || '').trim()] } },
      { projection: { role: 1, status: 1, name: 1 } }
    );
    const student = await students.findOne({ email }, { projection: { status: 1, name: 1, studentId: 1, batch: 1 } });
    const teacher = await teachers.findOne({ email }, { projection: { status: 1, name: 1, teacherId: 1 } });

    const record = student || teacher || user;
    if (!record) return res.status(404).json({ error: 'Account not found' });

    res.json({
      role: teacher ? 'teacher' : (user?.role || 'student'),
      status: record.status || 'pending',
      name: record.name || '',
      studentId: student?.studentId || '',
      teacherId: teacher?.teacherId || '',
      batch: student?.batch || '',
    });
  } catch {
    res.status(500).json({ error: 'Failed to check registration status' });
  }
});

// GET unified user details & role profile (authenticated owner or admin only)
router.get('/:email', verifyToken, async (req, res) => {
  try {
    const { users, students, teachers } = getCollections();
    const targetEmail = decodeURIComponent(String(req.params.email || '')).trim().toLowerCase();
    const authority = await resolveCallerAuthority(req);

    if (!authority.isAdmin && authority.email !== targetEmail) {
      return res.status(403).json({ error: 'Forbidden: You can only view your own account.' });
    }

    const user = await users.findOne({ email: { $in: [targetEmail, String(req.params.email || '').trim()] } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    let profile = null;
    if (user.role === 'student') {
      profile = await students.findOne({ email: user.email });
    } else if (user.role === 'teacher') {
      profile = await teachers.findOne({ email: user.email });
    }

    res.json({ user, profile });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch user details' });
  }
});

module.exports = router;
