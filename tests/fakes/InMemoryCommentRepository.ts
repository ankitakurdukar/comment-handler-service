import { CommentRepository } from "../../src/repositories/CommentRepository";
import { Comment, Post, PlatformComment } from "../../src/types";

let idCounter = 1;
const nextId = () => String(idCounter++);

export class InMemoryCommentRepository implements CommentRepository {
  posts = new Map<string, Post>();
  comments = new Map<string, Comment>();

  seedPost(post: Post) {
    this.posts.set(post.id, post);
  }

  seedComment(comment: Comment) {
    this.comments.set(comment.id, comment);
  }

  async getPostById(postId: string): Promise<Post | null> {
    return this.posts.get(postId) ?? null;
  }

  async getCommentsForPost(postId: string): Promise<Comment[]> {
    return [...this.comments.values()].filter((c) => c.postId === postId);
  }

  async getCommentById(commentId: string): Promise<Comment | null> {
    return this.comments.get(commentId) ?? null;
  }

  async upsertPlatformComments(
    postId: string,
    platformId: number,
    comments: PlatformComment[],
  ): Promise<Comment[]> {
    const result: Comment[] = [];
    for (const c of comments) {
      const existing = [...this.comments.values()].find(
        (existingC) =>
          existingC.platformId === platformId &&
          existingC.platformCommentId === c.platformCommentId,
      );
      const record: Comment = {
        id: existing?.id ?? nextId(),
        postId,
        platformId,
        platformCommentId: c.platformCommentId,
        parentCommentId: null,
        authorPlatformUserId: c.authorPlatformUserId,
        authorDisplayName: c.authorDisplayName,
        body: c.body,
        isOwnReply: false,
        status: "synced",
        platformCreatedAt: c.createdAt,
        syncedAt: new Date(),
      };
      this.comments.set(record.id, record);
      result.push(record);
    }
    return result;
  }

  async createPendingReply(params: {
    postId: string;
    platformId: number;
    parentCommentId: string;
    body: string;
  }): Promise<Comment> {
    const record: Comment = {
      id: nextId(),
      postId: params.postId,
      platformId: params.platformId,
      platformCommentId: null,
      parentCommentId: params.parentCommentId,
      authorPlatformUserId: "org-bot",
      authorDisplayName: "Org User",
      body: params.body,
      isOwnReply: true,
      status: "pending_reply",
      platformCreatedAt: null,
      syncedAt: new Date(),
    };
    this.comments.set(record.id, record);
    return record;
  }

  async markReplySynced(
    replyId: string,
    platformComment: PlatformComment,
  ): Promise<Comment> {
    const existing = this.comments.get(replyId)!;
    const updated: Comment = {
      ...existing,
      platformCommentId: platformComment.platformCommentId,
      status: "synced",
      platformCreatedAt: platformComment.createdAt,
      syncedAt: new Date(),
    };
    this.comments.set(replyId, updated);
    return updated;
  }

  async markReplyFailed(replyId: string): Promise<Comment> {
    const existing = this.comments.get(replyId)!;
    const updated: Comment = {
      ...existing,
      status: "failed",
      syncedAt: new Date(),
    };
    this.comments.set(replyId, updated);
    return updated;
  }
}
