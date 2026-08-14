export type PlatformSlug = "twitter" | "instagram" | "linkedin" | "facebook";

export type CommentStatus = "synced" | "pending_reply" | "failed";

/** A comment as stored in our own database. */
export interface Comment {
  id: string;
  postId: string;
  platformId: number;
  platformCommentId: string | null;
  parentCommentId: string | null;
  authorPlatformUserId: string;
  authorDisplayName: string;
  body: string;
  isOwnReply: boolean;
  status: CommentStatus;
  platformCreatedAt: Date | null;
  syncedAt: Date;
}

/** A comment as returned by a platform's own API, before we normalize it. */
export interface PlatformComment {
  platformCommentId: string;
  authorPlatformUserId: string;
  authorDisplayName: string;
  body: string;
  createdAt: Date;
  parentPlatformCommentId?: string | null;
}

export interface Post {
  id: string;
  platformId: number;
  platformPostId: string;
  userId: string;
  publishedAt: Date;
}

/** Thrown by a platform adapter when the remote call fails in a way the caller should know about. */
export class PlatformApiError extends Error {
  constructor(
    public readonly platform: PlatformSlug,
    public readonly retryable: boolean,
    message: string,
  ) {
    super(message);
    this.name = "PlatformApiError";
  }
}
