import multer from 'multer';
import path from 'path';

const MB = 1024 * 1024;

function makeUpload(extensions, maxBytes) {
    return multer({
        dest: 'uploads/',
        limits: { fileSize: maxBytes, files: 1, fields: 20 },
        fileFilter: (req, file, cb) => {
            if (extensions.includes(path.extname(file.originalname).toLowerCase())) return cb(null, true);
            const err = new Error(`File type not allowed. Accepted: ${extensions.join(', ')}`);
            err.status = 415;
            cb(err);
        },
    });
}

export const mediaUpload = makeUpload(
    ['.mp4', '.avi', '.mov', '.mkv', '.webm', '.jpg', '.jpeg', '.png', '.webp', '.bmp'], 50 * MB); // Supabase's free plan limit per file

export function uploadErrorHandler(err, req, res, next) {
    if (err instanceof multer.MulterError) {
        return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400)
            .json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'File is too large' : 'Invalid upload' });
    }
    if (err.status === 415) return res.status(415).json({ error: err.message });
    next(err);
}
