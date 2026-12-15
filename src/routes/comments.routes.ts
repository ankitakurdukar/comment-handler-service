import { Router, Request, Response } from "express";
import {
  CommentService,
  ConflictError,
  NotFoundError,
} from "../services/CommentService";

/**
 * REST API surface:
 *
 *   GET  /api/posts/:postId/comments?refresh=true
 *        -> retrieve comments for a published post.
 *           `refresh=true` forces a live re-sync from the platform first;
 *           omitted (default) serves from our local cache.
 *
 *   POST /api/comments/:commentId/replies
 *        body: { "body": "reply text" }
 *        -> reply to a specific comment. The reply is posted to the
 *           actual platform, then persisted locally.
 *
 * Auth: omitted from this exercise. In the real system every request here
 * would go through auth middleware that attaches the authenticated
 * Org User, and getComments/replyToComment would additionally verify
 * that the post/comment belongs to that user before acting on it.
 */
export function buildCommentsRouter(commentService: CommentService): Router {
  const router = Router();

  router.get("/posts/:postId/comments", async (req: Request, res: Response) => {
    try {
      const forceRefresh = String(req.query.refresh) === "true";
      const comments = await commentService.getComments(
        String(req.params.postId),
        { forceRefresh },
      );
      res.json({ data: comments });
    } catch (err) {
      handleError(err, res);
    }
  });

  router.post(
    "/comments/:commentId/replies",
    async (req: Request, res: Response) => {
      const { body } = req.body ?? {};
      if (typeof body !== "string" || body.trim().length === 0) {
        return res
          .status(400)
          .json({
            error: "Field 'body' is required and must be a non-empty string.",
          });
      }
      if (body.length > 2000) {
        return res
          .status(400)
          .json({ error: "Field 'body' must be 2000 characters or fewer." });
      }

      try {
        const reply = await commentService.replyToComment(
          String(req.params.commentId),
          body,
        );
        // 201: posted to the platform. 202: accepted, kept as pending_reply
        // for a retry (rate limit or temporary platform error). 502: the
        // platform rejected it.
        const statusCode =
          reply.status === "failed"
            ? 502
            : reply.status === "pending_reply"
              ? 202
              : 201;
        res.status(statusCode).json({ data: reply });
      } catch (err) {
        handleError(err, res);
      }
    },
  );

  return router;
}

function handleError(err: unknown, res: Response) {
  if (err instanceof NotFoundError) {
    return res.status(404).json({ error: err.message });
  }
  if (err instanceof ConflictError) {
    return res.status(409).json({ error: err.message });
  }
  // eslint-disable-next-line no-console
  console.error(err);
  return res.status(500).json({ error: "Internal server error" });
}
