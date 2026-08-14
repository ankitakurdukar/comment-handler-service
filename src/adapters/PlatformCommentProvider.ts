import { PlatformComment } from "../types";

/**
 * Every social platform exposes comments and replies differently (different
 * auth, pagination, payload shapes, rate limits). This interface is the seam
 * that lets CommentService stay platform-agnostic: adding a new platform
 * means writing one new adapter class, not touching the service, routes, or
 * DB layer.
 */
export interface PlatformCommentProvider {
  /** Fetch comments for a given post directly from the platform's API. */
  fetchComments(platformPostId: string): Promise<PlatformComment[]>;

  /**
   * Post a reply to a specific comment on the platform.
   * Returns the platform's own representation of the newly created reply
   * (in particular its platformCommentId), which the caller persists.
   */
  postReply(platformCommentId: string, body: string): Promise<PlatformComment>;
}
