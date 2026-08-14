import express from "express";
import { Pool } from "pg";
import { buildCommentsRouter } from "./routes/comments.routes";
import { CommentService, AccessTokenProvider } from "./services/CommentService";
import { PostgresCommentRepository } from "./repositories/PostgresCommentRepository";
import { PlatformSlug } from "./types";

// Stub token provider — in production this reads from an encrypted
// credentials store keyed by (userId, platform) and refreshes
// expired OAuth tokens transparently.
class EnvAccessTokenProvider implements AccessTokenProvider {
  async getToken(_userId: string, platform: PlatformSlug): Promise<string> {
    return (
      process.env[`${platform.toUpperCase()}_ACCESS_TOKEN`] ??
      "dev-placeholder-token"
    );
  }
}

export function buildApp(pool: Pool) {
  const app = express();
  app.use(express.json());

  const repo = new PostgresCommentRepository(pool);
  const commentService = new CommentService(repo, new EnvAccessTokenProvider());

  app.use("/api", buildCommentsRouter(commentService));

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  return app;
}
