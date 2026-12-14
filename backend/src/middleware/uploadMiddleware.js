import multer from 'multer';
import { ENV } from '../config/env.js';

const MB = 1024 * 1024;

function getMaxMultipartBytes() {
  const maxMb = Math.max(
    ENV.STORAGE.MAX_DOCUMENT_UPLOAD_MB || 15,
    ENV.STORAGE.MAX_CODE_UPLOAD_MB || 2,
    Math.min(ENV.STORAGE.MAX_VIDEO_UPLOAD_MB || 250, 50)
  );
  return maxMb * MB;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: getMaxMultipartBytes(),
    files: 1,
  },
});

export const uploadSingleResource = (req, res, next) => {
  const handler = upload.single('file');
  handler(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          message: 'Uploaded file exceeds the maximum multipart upload size limit.',
        });
      }
      return res.status(400).json({
        success: false,
        message: err.message || 'Invalid multipart file upload.',
      });
    }
    return next(err);
  });
};
