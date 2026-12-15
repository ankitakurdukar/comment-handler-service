import { CommentRepository } from "../repositories/CommentRepository";
import { PlatformAdapterFactory } from "../adapters/PlatformAdapterFactory";
import { Comment, PlatformSlug, PlatformApiError } from "../types";

export interface AccessTokenProvider {
  getToken(userId: string, platform: PlatformSlug): Promise<string>;
}

const PLATFORM_SLUGS: Record<number, PlatformSlug> = {
  1: "twitter",
  2: "instagram",
  3: "linkedin",
  4: "facebook",
};

export class NotFoundError extends Error {}

/** The request is valid, but the current state doesn't allow it (maps to HTTP 409). */
export class ConflictError extends Error {}

export class CommentService {
  constructor(
    private readonly repo: CommentRepository,
    private readonly tokens: AccessTokenProvider,
  ) {}

  /**
   * Returns comments for a post.
   *
   * Strategy: read-through cache. We serve from our local DB by default
   * (fast, no rate-limit cost, works even if the platform is briefly down),
   * and only hit the platform's live API when the caller explicitly asks
   * for a refresh. This assumption is called out in the README — a
   * production system would likely also refresh on a schedule or via
   * platform webhooks, neither of which is in scope for this exercise.
   */
  async getComments(
    postId: string,
    opts: { forceRefresh?: boolean } = {},
  ): Promise<Comment[]> {
    const post = await this.repo.getPostById(postId);
    if (!post) throw new NotFoundError(`Post ${postId} not found`);

    if (opts.forceRefresh) {
      const platform = PLATFORM_SLUGS[post.platformId];
      const token = await this.tokens.getToken(post.userId, platform);
      const adapter = PlatformAdapterFactory.create(
        platform,
        token,
        post.platformPostId,
      );
      const fresh = await adapter.fetchComments(post.platformPostId);
      await this.repo.upsertPlatformComments(post.id, post.platformId, fresh);
    }

    return this.repo.getCommentsForPost(postId);
  }

  /**
   * Reply to a comment. Written back to the platform, not just stored
   * locally — a "reply" that only exists in Org's DB isn't visible to
   * anyone on the actual post, so it wouldn't satisfy the requirement.
   *
   * Flow: write a 'pending_reply' row first (so we never lose the fact that
   * the user tried to send this, even if the process crashes mid-call),
   * call the platform, then reconcile status based on the outcome.
   */
  async replyToComment(commentId: string, body: string): Promise<Comment> {
    const parent = await this.repo.getCommentById(commentId);
    if (!parent) throw new NotFoundError(`Comment ${commentId} not found`);
    if (!parent.platformCommentId) {
      // Can't reply to a reply that hasn't itself synced to the platform yet.
      throw new ConflictError(
        `Comment ${commentId} has not been synced to its platform yet`,
      );
    }

    const post = await this.repo.getPostById(parent.postId);
    if (!post) throw new NotFoundError(`Post ${parent.postId} not found`);

    const pending = await this.repo.createPendingReply({
      postId: parent.postId,
      platformId: parent.platformId,
      parentCommentId: parent.id,
      body,
    });

    const platform = PLATFORM_SLUGS[parent.platformId];
    try {
      const token = await this.tokens.getToken(post.userId, platform);
      const adapter = PlatformAdapterFactory.create(
        platform,
        token,
        post.platformPostId,
      );
      const posted = await adapter.postReply(parent.platformCommentId, body);
      return this.repo.markReplySynced(pending.id, posted);
    } catch (err) {
      // Retryable errors (rate limits, transient 5xx) are left as
      // 'pending_reply' so a background job can retry them; anything else
      // is marked 'failed' so it surfaces to the user instead of silently
      // retrying forever.
      const retryable = err instanceof PlatformApiError && err.retryable;
      if (retryable) {
        return pending;
      }
      return this.repo.markReplyFailed(pending.id);
    }
  }
}
