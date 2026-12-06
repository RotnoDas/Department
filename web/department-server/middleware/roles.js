'use strict';

// Role guards for the attendance and face endpoints.
//
// They run after `verifyToken`. The caller is identified from the *verified* token (user id / email)
// and the real profile is then loaded from the database, so nothing the client sends in the request
// body or query string is ever trusted to say who the user is.

const { getCollections } = require('../config/db');
const { adminEmails } = require('../config/attendance');

const BLOCKED_STATUSES = new Set(['pending', 'rejected']);

async function findProfile(collection, tokenUser) {
  const userId = tokenUser?.sub ? String(tokenUser.sub) : null;
  const email = typeof tokenUser?.email === 'string' ? tokenUser.email.trim() : '';

  if (userId) {
    const byId = await collection.findOne({ userId });
    if (byId) return byId;
  }
  if (email) {
    return collection.findOne({ email: { $in: [email, email.toLowerCase()] } });
  }
  return null;
}

/** Attach `req.student`. With `{ approved: true }`, pending/rejected accounts are refused. */
const requireStudent =
  ({ approved = false } = {}) =>
  async (req, res, next) => {
    try {
      const { students } = getCollections();
      const student = await findProfile(students, req.user);
      if (!student) {
        return res.status(403).json({
          error: 'No student profile is linked to this account.',
          code: 'NOT_A_STUDENT',
        });
      }
      if (approved && BLOCKED_STATUSES.has(student.status)) {
        return res.status(403).json({
          error: 'Your account is awaiting approval by the department administrator.',
          code: 'ACCOUNT_NOT_APPROVED',
        });
      }
      req.student = student;
      // The id the rest of the attendance code keys on: the better-auth user id from the token.
      req.userId = String(student.userId || req.user.sub);
      return next();
    } catch (err) {
      console.error('[requireStudent]', err);
      return res.status(500).json({ error: 'Failed to load student profile.' });
    }
  };

/** Attach `req.teacher`. Pending/rejected faculty are refused. */
const requireTeacher = async (req, res, next) => {
  try {
    const { teachers } = getCollections();
    let teacher = await findProfile(teachers, req.user);
    if (!teacher) {
      const email = String(req.user?.email || '').trim().toLowerCase();
      if (req.user?.role === 'admin' || adminEmails.includes(email)) {
        teacher = {
          name: req.user?.name || 'Administrator',
          email: req.user?.email,
          role: 'admin',
          userId: String(req.user?.sub || 'admin'),
          status: 'approved',
        };
      } else {
        return res.status(403).json({ error: 'No faculty profile is linked to this account.', code: 'NOT_A_TEACHER' });
      }
    }
    if (BLOCKED_STATUSES.has(teacher.status)) {
      return res.status(403).json({
        error: 'Your faculty account is awaiting approval by the department administrator.',
        code: 'ACCOUNT_NOT_APPROVED',
      });
    }
    req.teacher = teacher;
    req.userId = String(teacher.userId || req.user.sub || teacher._id);
    return next();
  } catch (err) {
    console.error('[requireTeacher]', err);
    return res.status(500).json({ error: 'Failed to load faculty profile.' });
  }
};

/**
 * Administrators only. Verifies both the token claim AND the authoritative MongoDB user record
 * / ADMIN_EMAILS allow-list so forged client claims or revoked/pending accounts cannot pass.
 */
const requireAdmin = async (req, res, next) => {
  try {
    const email = String(req.user?.email || '').trim().toLowerCase();
    const userId = req.user?.sub ? String(req.user.sub) : null;
    const { users } = getCollections();

    const dbUser = users
      ? await users.findOne({
          $or: [
            ...(email ? [{ email }, { email: String(req.user?.email || '').trim() }] : []),
            ...(userId ? [{ id: userId }] : []),
          ],
        })
      : null;

    if (dbUser && BLOCKED_STATUSES.has(dbUser.status)) {
      return res.status(403).json({ error: 'Administrator account is not active.', code: 'ACCOUNT_NOT_APPROVED' });
    }

    const isAllowlisted = Boolean(email && adminEmails.includes(email));
    const hasDbAdminRole = dbUser ? dbUser.role === 'admin' : false;
    const hasTokenAdminRole = req.user?.role === 'admin';

    if ((hasDbAdminRole && hasTokenAdminRole) || (isAllowlisted && (hasDbAdminRole || !dbUser))) {
      req.adminUser = dbUser || req.user;
      return next();
    }

    return res.status(403).json({ error: 'Administrator access required.', code: 'NOT_AN_ADMIN' });
  } catch (err) {
    console.error('[requireAdmin]', err);
    return res.status(500).json({ error: 'Failed to verify administrator permissions.' });
  }
};

/**
 * Helper for route handlers: verifies admin authority against DB/allowlist or teacher authority.
 */
async function resolveCallerAuthority(req) {
  const email = String(req.user?.email || '').trim().toLowerCase();
  const userId = req.user?.sub ? String(req.user.sub) : null;
  const { users, students, teachers } = getCollections();

  const dbUser = users
    ? await users.findOne({
        $or: [
          ...(email ? [{ email }, { email: String(req.user?.email || '').trim() }] : []),
          ...(userId ? [{ id: userId }] : []),
        ],
      })
    : null;

  const isBlocked = Boolean(dbUser && BLOCKED_STATUSES.has(dbUser.status));
  const isAllowlisted = Boolean(email && adminEmails.includes(email));
  const isAdmin =
    !isBlocked &&
    ((dbUser?.role === 'admin' && req.user?.role === 'admin') ||
      (isAllowlisted && (dbUser?.role === 'admin' || !dbUser)));

  if (isAdmin) {
    return { role: 'admin', isAdmin: true, isTeacher: true, isStudent: false, isBlocked, email, userId, dbUser };
  }

  const teacher = teachers ? await findProfile(teachers, req.user) : null;
  if (teacher && !BLOCKED_STATUSES.has(teacher.status)) {
    return { role: 'teacher', isAdmin: false, isTeacher: true, isStudent: false, isBlocked: false, email, userId, dbUser, teacher };
  }

  const student = students ? await findProfile(students, req.user) : null;
  return {
    role: 'student',
    isAdmin: false,
    isTeacher: false,
    isStudent: Boolean(student),
    isBlocked: isBlocked || (student ? BLOCKED_STATUSES.has(student.status) : false),
    email,
    userId,
    dbUser,
    student,
  };
}

/** These responses are personal and time-sensitive; never let a browser or proxy cache them. */
const noStore = (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

module.exports = { requireStudent, requireTeacher, requireAdmin, resolveCallerAuthority, noStore, BLOCKED_STATUSES };
