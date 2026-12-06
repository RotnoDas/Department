'use strict';

const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');

/**
 * Resolve writable upload directory.
 * On Vercel Serverless Functions, /var/task is read-only (EROFS), so we stage
 * temporary Multer files in /tmp/uploads before persisting to Vercel Blob.
 */
const UPLOAD_ROOT = process.env.VERCEL
  ? path.join('/tmp', 'uploads')
  : path.join(__dirname, '..', 'uploads');

function ensureUploadDir(subdir) {
  const dir = subdir ? path.join(UPLOAD_ROOT, subdir) : UPLOAD_ROOT;
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getBlobAccess() {
  return process.env.VERCEL_BLOB_ACCESS === 'public' ? 'public' : 'private';
}

function normalizeBlobPathname(filePathOrUrl) {
  if (!filePathOrUrl || typeof filePathOrUrl !== 'string') return '';
  if (/^https?:\/\//i.test(filePathOrUrl)) {
    return filePathOrUrl;
  }
  return filePathOrUrl.replace(/^\/+/, '');
}

/**
 * Persist an uploaded Multer file to Vercel Blob when BLOB_READ_WRITE_TOKEN is configured,
 * while preserving the `/uploads/<subdir>/<filename>` relative path convention used by DB records and proxies.
 */
async function persistUpload(file, subdir) {
  if (!file) return null;
  const relativeUrl = `/uploads/${subdir}/${file.filename}`;

  if (process.env.BLOB_READ_WRITE_TOKEN && file.path && fs.existsSync(file.path)) {
    try {
      const { put } = require('@vercel/blob');
      const pathname = `uploads/${subdir}/${file.filename}`;
      const buffer = await fs.promises.readFile(file.path);
      await put(pathname, buffer, {
        access: getBlobAccess(),
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: file.mimetype || 'application/octet-stream',
      });
    } catch (err) {
      console.error(`[storage] Failed to upload ${relativeUrl} to Vercel Blob:`, err.message);
      throw err;
    } finally {
      // Free ephemeral /tmp disk on serverless after pushing to durable Blob storage
      if (process.env.VERCEL) {
        fs.promises.unlink(file.path).catch(() => {});
      }
    }
  }

  return relativeUrl;
}

/**
 * Delete a stored file from local/tmp disk and Vercel Blob (best-effort).
 */
function removeUploadedFile(filePathOrUrl) {
  if (!filePathOrUrl || typeof filePathOrUrl !== 'string') return;

  try {
    if (filePathOrUrl.startsWith('/uploads/')) {
      const relativeFromUploads = filePathOrUrl.replace(/^\/uploads\//, '');
      const fullPath = path.resolve(UPLOAD_ROOT, relativeFromUploads);
      if (fullPath.startsWith(path.resolve(UPLOAD_ROOT)) && fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    }
  } catch (err) {
    console.warn('[storage] Could not remove local file:', filePathOrUrl, err.message);
  }

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      const { del } = require('@vercel/blob');
      const target = normalizeBlobPathname(filePathOrUrl);
      if (target) {
        Promise.resolve(del(target)).catch((err) => {
          console.warn('[storage] Could not delete Vercel Blob object:', target, err?.message || err);
        });
      }
    } catch (err) {
      console.warn('[storage] Vercel Blob delete helper failed:', err.message);
    }
  }
}

/**
 * Express fallback handler for `/uploads/*` when running on serverless instances where
 * local `/tmp` does not have files uploaded by another container.
 */
async function serveUploadFromBlob(req, res, next) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return next();
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return next();
  }

  try {
    const cleanRel = decodeURIComponent(String(req.path || '')).replace(/^\/+/, '');
    if (!cleanRel || cleanRel.includes('..') || cleanRel.includes('\0')) {
      return res.status(400).json({ error: 'Invalid file path' });
    }

    const pathname = `uploads/${cleanRel}`;
    const { get } = require('@vercel/blob');
    const result = await get(pathname, {
      access: getBlobAccess(),
      ifNoneMatch: req.headers['if-none-match'],
    });

    if (!result) {
      return next();
    }
    if (result.statusCode === 304) {
      return res.status(304).end();
    }

    if (result.blob?.contentType) {
      res.setHeader('Content-Type', result.blob.contentType);
    }
    if (result.blob?.size !== undefined) {
      res.setHeader('Content-Length', String(result.blob.size));
    }
    if (result.blob?.etag) {
      res.setHeader('ETag', result.blob.etag);
    }
    res.setHeader(
      'Cache-Control',
      cleanRel.startsWith('assignments/') || cleanRel.startsWith('course-messages/')
        ? 'private, no-store'
        : 'public, max-age=3600'
    );

    if (req.method === 'HEAD') {
      if (result.stream?.cancel) result.stream.cancel().catch(() => {});
      return res.status(200).end();
    }

    const nodeStream = Readable.fromWeb(result.stream);
    nodeStream.on('error', (streamErr) => {
      console.warn('[storage] Blob stream error:', streamErr.message);
      if (!res.headersSent) {
        res.status(500).end();
      } else {
        res.destroy(streamErr);
      }
    });
    return nodeStream.pipe(res);
  } catch (err) {
    if (err?.name === 'BlobNotFoundError' || err?.status === 404) {
      return next();
    }
    console.warn('[storage] Failed to fetch upload from Vercel Blob:', err?.message || err);
    return next();
  }
}

module.exports = {
  UPLOAD_ROOT,
  ensureUploadDir,
  persistUpload,
  removeUploadedFile,
  serveUploadFromBlob,
};
