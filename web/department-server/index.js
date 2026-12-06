// Load .env first: config modules read process.env when they are first required.
const dotenv = require('dotenv');
dotenv.config();

const express = require('express');
const http = require('http');
const cors = require('cors');
const { connectDB } = require('./config/db');
const { seedInitialData } = require('./utils/seed');
const { UPLOAD_ROOT, ensureUploadDir, serveUploadFromBlob } = require('./utils/storage');

// Import modular route handlers
const authRoutes = require('./routes/auth.routes');
const studentRoutes = require('./routes/student.routes');
const teacherRoutes = require('./routes/teacher.routes');
const adminRoutes = require('./routes/admin.routes');
const userRoutes = require('./routes/user.routes');
const noticeRoutes = require('./routes/notice.routes');
const courseRoutes = require('./routes/course.routes');
const routineRoutes = require('./routes/routine.routes');
const attendanceRoutes = require('./routes/attendance.routes');
const faceRoutes = require('./routes/face.routes');
const assignmentRoutes = require('./routes/assignment.routes');
const materialRoutes = require('./routes/material.routes');
const classTestRoutes = require('./routes/classTest.routes');
const supportRoutes = require('./routes/support.routes');
const resultRoutes = require('./routes/result.routes');
const courseMessageRoutes = require('./routes/courseMessage.routes');
const aiStudyRoutes = require('./routes/aiStudy.routes');
const attendanceConfig = require('./config/attendance');
const { verifyToken } = require('./middleware/auth');
const {
  securityHeaders,
  createRateLimiter,
  hasValidInternalProxySecret,
  hardenUploadHeaders,
} = require('./middleware/security');

const path = require('path');
const fs = require('fs');

const app = express();
app.disable('x-powered-by');
const port = process.env.PORT || 5000;
const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:3000";

app.use(securityHeaders);

const globalRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 350,
  keyPrefix: 'api-global',
  message: 'Too many requests from this IP. Please try again in a moment.',
});
app.use('/api', globalRateLimiter);

// Ensure upload directories exist
ensureUploadDir('notices');
ensureUploadDir('assignments');
ensureUploadDir('materials');
ensureUploadDir('course-messages');

const extraAllowedOrigins = String(process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const allowedOrigins = new Set([
  CLIENT_URL,
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:3001",
  "http://127.0.0.1:3001",
  ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
  ...(process.env.VERCEL_PROJECT_PRODUCTION_URL ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`] : []),
  ...extraAllowedOrigins,
]);

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

const largeMediaJsonParser = express.json({ limit: "25mb" });
const standardJsonParser = express.json({ limit: "2mb" });
app.use((req, res, next) => {
  if (
    req.path.startsWith('/api/face') ||
    req.path.startsWith('/api/attendance/student/mark') ||
    req.path.startsWith('/api/students/profile') ||
    req.path.startsWith('/api/teachers/profile')
  ) {
    return largeMediaJsonParser(req, res, next);
  }
  return standardJsonParser(req, res, next);
});
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

// Static uploads (protected folders require valid user JWT or trusted Next.js server proxy)
const requireUploadAuthForPrivateDirs = (req, res, next) => {
  if (req.path.startsWith('/assignments') || req.path.startsWith('/course-messages')) {
    if (hasValidInternalProxySecret(req)) {
      return next();
    }
    return verifyToken(req, res, next);
  }
  return next();
};
app.use('/uploads', requireUploadAuthForPrivateDirs, hardenUploadHeaders, express.static(UPLOAD_ROOT), serveUploadFromBlob);

// Fast health check before DB init
app.get('/api/health', (req, res) => {
  res.json({ ok: true, status: 'healthy', service: 'department-server' });
});

// Lazy serverless initialization (DB connection, indexes, initial seed)
let initPromise = null;
function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      const { collections } = await connectDB();
      await seedInitialData(collections);
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

app.use(async (req, res, next) => {
  if (req.path === '/' || req.path === '/api/health') {
    return next();
  }
  try {
    await ensureInitialized();
    return next();
  } catch (err) {
    console.error('[server] Database initialization failed:', err);
    return res.status(503).json({ success: false, error: 'Database unavailable' });
  }
});

// ── MOUNT ROUTERS ─────────────────────────────────────────────
// Auth routes (/api/me)
app.use('/api', authRoutes);

// Students (/api/students)
app.use('/api/students', studentRoutes);

// Teachers (/api/teachers)
app.use('/api/teachers', teacherRoutes);

// Admin & Stats (/api/admin)
app.use('/api/admin', adminRoutes);

// Unified User Profile (/api/users)
app.use('/api/users', userRoutes);

// Notices (/api/notices)
app.use('/api/notices', noticeRoutes);

// Curriculum Courses (/api/courses)
app.use('/api/courses', courseRoutes);

// Academic Routines (/api/routines & aliases)
app.use('/api/routines', routineRoutes);
app.get('/api/admin/routine', verifyToken, routineRoutes.handleAdminGetRoutine);
app.post('/api/admin/routine', verifyToken, routineRoutes.handleAdminSaveRoutineSlot);
app.get('/api/student/routine', verifyToken, routineRoutes.handleStudentGetRoutine);
app.get('/api/teacher/routine', verifyToken, routineRoutes.handleTeacherGetRoutine);

// Smart Geofence Attendance (/api/attendance) and face enrollment (/api/face)
app.use('/api/attendance', attendanceRoutes);
app.use('/api/face', faceRoutes);

// Coursework & Assignments (/api/assignments)
app.use('/api/assignments', assignmentRoutes);

// Course Study Materials & Slides (/api/materials)
app.use('/api/materials', materialRoutes);

// Offline Class Tests & Marks (/api/class-tests)
app.use('/api/class-tests', classTestRoutes);

// Support & Complaints (/api/support)
app.use('/api/support', supportRoutes);

// Academic Semester Results & Grade Sheets (/api/results)
app.use('/api/results', resultRoutes);

// Direct WhatsApp-like Course Messaging (/api/course-messages)
app.use('/api/course-messages', courseMessageRoutes);

// AI Note Summary & Quiz Generator (/api/ai-study)
app.use('/api/ai-study', aiStudyRoutes);

// ── ROOT & HEALTH ─────────────────────────────────────────────
app.get('/', (req, res) => {
  res.send('Department Server is running!');
});

// ── DATABASE & SERVER INITIALIZATION ──────────────────────────
async function startServer() {
  try {
    await ensureInitialized();

    const server = http.createServer({ maxHeaderSize: 65536 }, app);
    server.listen(port, () => {
      console.log(`Department Server listening on port ${port}`);
      console.log(
        `[attendance] window=${attendanceConfig.windowMinutes}min radius=${attendanceConfig.radiusMeters}m ` +
          `tz=${attendanceConfig.timezone} locations=${attendanceConfig.locations.length} face=${attendanceConfig.face.url}`
      );
      if (attendanceConfig.devMode) {
        console.warn(
          '[attendance] *** DEV MODE IS ON *** The 10 m location check is relaxed and test windows can be opened. ' +
            'Set ATTENDANCE_DEV_MODE=false before real use. Face verification is never skipped.'
        );
      }
    });
  } catch (err) {
    console.error("Failed to start server:", err);
    process.exit(1);
  }
}

if (!process.env.VERCEL) {
  startServer();
}

module.exports = app;
