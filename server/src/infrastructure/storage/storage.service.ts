import * as Minio from "minio";
import { env } from "../../config/env.js";

const client = new Minio.Client({
  endPoint: env.MINIO_ENDPOINT,
  port: env.MINIO_PORT,
  useSSL: false,
  accessKey: env.MINIO_ACCESS_KEY,
  secretKey: env.MINIO_SECRET_KEY,
});
const bucket = env.MINIO_BUCKET;

export const storage = {
  async init() {
    if (!(await client.bucketExists(bucket))) await client.makeBucket(bucket);
  },
  async upload(key: string, localPath: string) {
    await client.fPutObject(bucket, key, localPath);
  },
  async download(key: string, localPath: string) {
    await client.fGetObject(bucket, key, localPath);
  },
  async list(prefix: string) {
    const keys: string[] = [];
    for await (const obj of client.listObjectsV2(bucket, prefix, true)) {
      if (obj.name) keys.push(obj.name);
    }
    return keys;
  },
};
