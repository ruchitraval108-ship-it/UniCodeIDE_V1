import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ENV } from '../../config/env.js';

let customAdapter = null;
let cachedS3Client = null;

/**
 * Allows injecting a mock S3-compatible adapter in automated tests.
 */
export function setStorageAdapter(adapter) {
  customAdapter = adapter;
}

export function resetStorageAdapter() {
  customAdapter = null;
  cachedS3Client = null;
}

export function isStorageConfigured() {
  if (customAdapter) return true;
  const s = ENV.STORAGE;
  return Boolean(s.ENDPOINT && s.BUCKET_NAME && s.ACCESS_KEY_ID && s.SECRET_ACCESS_KEY);
}

function getS3Client() {
  if (!isStorageConfigured()) {
    const err = new Error(
      'Object storage (Cloudflare R2 / S3) is not configured. Please set R2_ENDPOINT, R2_BUCKET_NAME, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY.'
    );
    err.statusCode = 503;
    err.code = 'STORAGE_NOT_CONFIGURED';
    throw err;
  }

  if (!cachedS3Client) {
    cachedS3Client = new S3Client({
      region: ENV.STORAGE.REGION || 'auto',
      endpoint: ENV.STORAGE.ENDPOINT,
      credentials: {
        accessKeyId: ENV.STORAGE.ACCESS_KEY_ID,
        secretAccessKey: ENV.STORAGE.SECRET_ACCESS_KEY,
      },
      forcePathStyle: false,
    });
  }
  return cachedS3Client;
}

export const storageService = {
  isConfigured() {
    return isStorageConfigured();
  },

  async uploadObject({ key, buffer, contentType, metadata = {} }) {
    if (customAdapter) {
      return customAdapter.uploadObject({ key, buffer, contentType, metadata });
    }

    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: ENV.STORAGE.BUCKET_NAME,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        Metadata: metadata,
      })
    );

    return { key, bucket: ENV.STORAGE.BUCKET_NAME };
  },

  async createPresignedUploadUrl({ key, contentType, contentLength, expiresIn = 300 }) {
    if (customAdapter) {
      return customAdapter.createPresignedUploadUrl({
        key,
        contentType,
        contentLength,
        expiresIn,
      });
    }

    const client = getS3Client();
    const command = new PutObjectCommand({
      Bucket: ENV.STORAGE.BUCKET_NAME,
      Key: key,
      ContentType: contentType,
      ContentLength: contentLength,
    });

    const uploadUrl = await getSignedUrl(client, command, { expiresIn });
    return { uploadUrl, key, expiresIn };
  },

  async headObject({ key }) {
    if (customAdapter) {
      return customAdapter.headObject({ key });
    }

    const client = getS3Client();
    try {
      const res = await client.send(
        new HeadObjectCommand({
          Bucket: ENV.STORAGE.BUCKET_NAME,
          Key: key,
        })
      );
      return {
        exists: true,
        contentLength: res.ContentLength ?? null,
        contentType: res.ContentType ?? null,
      };
    } catch (err) {
      if (err?.$metadata?.httpStatusCode === 404 || err?.name === 'NotFound') {
        return { exists: false };
      }
      throw err;
    }
  },

  async createPresignedDownloadUrl({
    key,
    filename,
    expiresIn = ENV.STORAGE.SIGNED_URL_TTL_SECONDS || 300,
    inline = false,
  }) {
    if (customAdapter) {
      return customAdapter.createPresignedDownloadUrl({
        key,
        filename,
        expiresIn,
        inline,
      });
    }

    const client = getS3Client();
    const safeName = String(filename || 'resource').replace(/["\r\n]/g, '_');
    const disposition = inline
      ? `inline; filename="${safeName}"`
      : `attachment; filename="${safeName}"`;

    const command = new GetObjectCommand({
      Bucket: ENV.STORAGE.BUCKET_NAME,
      Key: key,
      ResponseContentDisposition: disposition,
    });

    const downloadUrl = await getSignedUrl(client, command, { expiresIn });
    return { downloadUrl, expiresIn };
  },

  async getObjectBuffer({ key, range = null }) {
    if (customAdapter?.getObjectBuffer) {
      return customAdapter.getObjectBuffer({ key, range });
    }
    if (customAdapter?.objects instanceof Map) {
      const obj = customAdapter.objects.get(key);
      if (!obj) {
        const err = new Error('NoSuchKey');
        err.name = 'NoSuchKey';
        err.$metadata = { httpStatusCode: 404 };
        throw err;
      }
      return {
        buffer: obj.buffer,
        contentType: obj.contentType || null,
        contentLength: obj.size ?? obj.buffer?.length ?? 0,
      };
    }

    const client = getS3Client();
    const res = await client.send(
      new GetObjectCommand({
        Bucket: ENV.STORAGE.BUCKET_NAME,
        Key: key,
        ...(range ? { Range: range } : {}),
      })
    );
    const bytes = await res.Body.transformToByteArray();
    return {
      buffer: Buffer.from(bytes),
      contentType: res.ContentType ?? null,
      contentLength: res.ContentLength ?? bytes.length,
    };
  },

  async deleteObject({ key }) {
    if (!key) return { deleted: false };
    if (customAdapter) {
      return customAdapter.deleteObject({ key });
    }

    const client = getS3Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: ENV.STORAGE.BUCKET_NAME,
        Key: key,
      })
    );
    return { deleted: true, key };
  },
};
