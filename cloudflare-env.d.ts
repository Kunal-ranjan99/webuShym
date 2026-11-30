declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    ADMIN_SETUP_HASH?: string;
    ADMIN_SETUP_EXPIRES?: string;
    BUCKET?: R2Bucket;
  }
}
