import { Comment, Post, PlatformComment } from "../types";

/**
 * Repository interface, kept separate from the Postgres implementation so
 * CommentService can be unit-tested with an in-memory fake instead of a
 * real database (see tests/commentService.test.ts).
 */
export interface CommentRepository {
  getPostById(postId: string): Promise<Post | null>;

  getCommentsForPost(postId: string): Promise<Comment[]>;

  getCommentById(commentId: string): Promise<Comment | null>;

  /**
   * Insert-or-update comments fetched from a platform, keyed on
   * (platformId, platformCommentId), so re-syncing the same post repeatedly
   * doesn't create duplicates.
   */
  upsertPlatformComments(postId: string, platformId: number, comments: PlatformComment[]): Promise<Comment[]>;

  /**
   * Store our own outgoing reply. Starts in 'pending_reply' before the
   * platform call happens, then gets updated once we hear back — see
   * CommentService.replyToComment for the flow.
   */
  createPendingReply(params: {
    postId: string;
    platformId: number;
    parentCommentId: string;
    body: string;
  }): Promise<Comment>;

  markReplySynced(replyId: string, platformComment: PlatformComment): Promise<Comment>;

  markReplyFailed(replyId: string): Promise<Comment>;
}
