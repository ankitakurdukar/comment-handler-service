import { Pool } from "pg";
import { CommentRepository } from "./CommentRepository";
import { Comment, Post, PlatformComment } from "../types";

function rowToComment(row: any): Comment {
  return {
    id: String(row.id),
    postId: String(row.post_id),
    platformId: row.platform_id,
    platformCommentId: row.platform_comment_id,
    parentCommentId: row.parent_comment_id
      ? String(row.parent_comment_id)
      : null,
    authorPlatformUserId: row.author_platform_user_id,
    authorDisplayName: row.author_display_name,
    body: row.body,
    isOwnReply: row.is_own_reply,
    status: row.status,
    platformCreatedAt: row.platform_created_at,
    syncedAt: row.synced_at,
  };
}

export class PostgresCommentRepository implements CommentRepository {
  constructor(private readonly pool: Pool) {}

  async getPostById(postId: string): Promise<Post | null> {
    const { rows } = await this.pool.query(
      "SELECT * FROM posts WHERE id = $1",
      [postId],
    );
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      id: String(r.id),
      platformId: r.platform_id,
      platformPostId: r.platform_post_id,
      userId: String(r.user_id),
      publishedAt: r.published_at,
    };
  }

  async getCommentsForPost(postId: string): Promise<Comment[]> {
    const { rows } = await this.pool.query(
      "SELECT * FROM comments WHERE post_id = $1 ORDER BY platform_created_at ASC NULLS LAST, id ASC",
      [postId],
    );
    return rows.map(rowToComment);
  }

  async getCommentById(commentId: string): Promise<Comment | null> {
    const { rows } = await this.pool.query(
      "SELECT * FROM comments WHERE id = $1",
      [commentId],
    );
    return rows.length ? rowToComment(rows[0]) : null;
  }

  async upsertPlatformComments(
    postId: string,
    platformId: number,
    comments: PlatformComment[],
  ): Promise<Comment[]> {
    const results: Comment[] = [];
    // Sequential upserts keep this simple and correct for a take-home;
    // a production version would batch this into a single multi-row
    // INSERT ... ON CONFLICT for a busy post with hundreds of comments.
    for (const c of comments) {
      const { rows } = await this.pool.query(
        `INSERT INTO comments
           (post_id, platform_id, platform_comment_id, parent_comment_id,
            author_platform_user_id, author_display_name, body,
            is_own_reply, status, platform_created_at)
         VALUES ($1,$2,$3,
           (SELECT id FROM comments WHERE platform_id = $2 AND platform_comment_id = $4),
           $5,$6,$7,false,'synced',$8)
         ON CONFLICT (platform_id, platform_comment_id)
         DO UPDATE SET body = EXCLUDED.body, synced_at = now()
         RETURNING *`,
        [
          postId,
          platformId,
          c.platformCommentId,
          c.parentPlatformCommentId ?? null,
          c.authorPlatformUserId,
          c.authorDisplayName,
          c.body,
          c.createdAt,
        ],
      );
      results.push(rowToComment(rows[0]));
    }
    return results;
  }

  async createPendingReply(params: {
    postId: string;
    platformId: number;
    parentCommentId: string;
    body: string;
  }): Promise<Comment> {
    const { rows } = await this.pool.query(
      `INSERT INTO comments
         (post_id, platform_id, platform_comment_id, parent_comment_id,
          author_platform_user_id, author_display_name, body,
          is_own_reply, status)
       VALUES ($1,$2,NULL,$3,'org-bot','Org User',$4,true,'pending_reply')
       RETURNING *`,
      [params.postId, params.platformId, params.parentCommentId, params.body],
    );
    return rowToComment(rows[0]);
  }

  async markReplySynced(
    replyId: string,
    platformComment: PlatformComment,
  ): Promise<Comment> {
    const { rows } = await this.pool.query(
      `UPDATE comments
       SET platform_comment_id = $2, status = 'synced', platform_created_at = $3, synced_at = now()
       WHERE id = $1
       RETURNING *`,
      [replyId, platformComment.platformCommentId, platformComment.createdAt],
    );
    return rowToComment(rows[0]);
  }

  async markReplyFailed(replyId: string): Promise<Comment> {
    const { rows } = await this.pool.query(
      `UPDATE comments SET status = 'failed', synced_at = now() WHERE id = $1 RETURNING *`,
      [replyId],
    );
    return rowToComment(rows[0]);
  }
}
