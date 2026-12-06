'use strict';

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { ObjectId } = require('mongodb');
const { getCollections } = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { requireTeacher, noStore } = require('../middleware/roles');
const { escapeRegex, createSafeFileFilter } = require('../middleware/security');

const router = express.Router();
router.use(noStore);

// Ensure upload directory exists
const materialsDir = path.join(__dirname, '..', 'uploads', 'materials');
fs.mkdirSync(materialsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, materialsDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    const sanitizedBase = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_');
    cb(null, `material-${uniqueSuffix}-${sanitizedBase}${ext}`);
  },
});

const upload = multer({
  storage,
  fileFilter: createSafeFileFilter(),
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB
});

// ── GET /api/materials ────────────────────────────────────────
// Query: ?semester=7&course=CSE4201&search=...
router.get('/', verifyToken, async (req, res) => {
  try {
    const { materials } = getCollections();
    const { semester, course, search } = req.query;

    const conditions = [];
    if (semester && semester !== 'all') {
      const semNum = String(semester).replace(/[^0-9]/g, '');
      const semConditions = [
        { semester: semester },
        { semester: semNum },
        { semester: `${semNum}th Semester` },
      ];
      if (semNum && !isNaN(Number(semNum))) {
        semConditions.push({ semester: Number(semNum) });
      }
      conditions.push({ $or: semConditions });
    }
    if (course && course !== 'all') {
      const clean = String(course).replace(/[\s-]/g, '');
      conditions.push({ course: { $regex: clean.split('').join('\\s*[-]?\\s*'), $options: 'i' } });
    }
    if (search) {
      const safeSearch = escapeRegex(String(search).trim());
      conditions.push({
        $or: [
          { title: { $regex: safeSearch, $options: 'i' } },
          { course: { $regex: safeSearch, $options: 'i' } },
          { teacherName: { $regex: safeSearch, $options: 'i' } },
          { type: { $regex: safeSearch, $options: 'i' } },
        ],
      });
    }

    const query = conditions.length > 0 ? { $and: conditions } : {};

    const list = await materials.find(query).sort({ createdAt: -1 }).toArray();
    res.json({ success: true, count: list.length, materials: list });
  } catch (err) {
    console.error('Error fetching materials:', err);
    res.status(500).json({ error: 'Failed to fetch study materials' });
  }
});

// ── POST /api/materials (Teacher Uploads Study Material) ───────
router.post('/', verifyToken, requireTeacher, upload.single('file'), async (req, res) => {
  try {
    const { materials } = getCollections();
    const { title, course, type, semester, teacherName, teacherEmail } = req.body;

    if (!title || !course) {
      return res.status(400).json({ error: 'Title and Course are required.' });
    }

    let filePath = null;
    let originalName = null;
    let fileMime = null;
    let fileSize = 0;

    if (req.file) {
      filePath = `/uploads/materials/${req.file.filename}`;
      originalName = req.file.originalname;
      fileMime = req.file.mimetype;
      fileSize = req.file.size;
    }

    const doc = {
      title: title.trim(),
      course: course.trim(),
      type: type || 'Lecture Slides (PDF)',
      semester: String(semester || '1').trim(),
      teacherName: teacherName || 'Faculty Instructor',
      teacherEmail: teacherEmail || '',
      filePath,
      originalName,
      fileMime,
      fileSize,
      date: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await materials.insertOne(doc);
    res.status(201).json({
      success: true,
      message: 'Study material uploaded successfully!',
      material: { ...doc, _id: result.insertedId, id: String(result.insertedId) },
    });
  } catch (err) {
    console.error('Error uploading material:', err);
    res.status(500).json({ error: 'Failed to upload study material' });
  }
});

// ── DELETE /api/materials/:id ────────────────────────────────
router.delete('/:id', verifyToken, requireTeacher, async (req, res) => {
  try {
    const { materials } = getCollections();
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid material ID' });
    }

    const material = await materials.findOne({ _id: new ObjectId(id) });
    if (!material) {
      return res.status(404).json({ error: 'Material not found' });
    }

    if (material.filePath) {
      const diskPath = path.join(__dirname, '..', material.filePath.replace(/^\//, ''));
      try {
        if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);
      } catch (e) {
        console.warn('Could not delete material file from disk:', e.message);
      }
    }

    await materials.deleteOne({ _id: new ObjectId(id) });
    res.json({ success: true, message: 'Study material deleted successfully.' });
  } catch (err) {
    console.error('Error deleting material:', err);
    res.status(500).json({ error: 'Failed to delete study material' });
  }
});

module.exports = router;
