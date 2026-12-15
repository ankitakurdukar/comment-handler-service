import {
  CommentService,
  ConflictError,
  NotFoundError,
} from "../src/services/CommentService";
import { InMemoryCommentRepository } from "./fakes/InMemoryCommentRepository";
import { FakeAccessTokenProvider } from "./fakes/FakeAccessTokenProvider";

function makeService(tokenProvider = new FakeAccessTokenProvider()) {
  const repo = new InMemoryCommentRepository();
  const service = new CommentService(repo, tokenProvider);
  return { repo, service };
}

describe("CommentService.getComments", () => {
  it("throws NotFoundError for a post that does not exist", async () => {
    const { service } = makeService();
    await expect(service.getComments("does-not-exist")).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("returns comments from the local cache without hitting the platform by default", async () => {
    const { repo, service } = makeService();
    repo.seedPost({
      id: "p1",
      platformId: 1,
      platformPostId: "tw_123",
      userId: "u1",
      publishedAt: new Date(),
    });
    repo.seedComment({
      id: "c1",
      postId: "p1",
      platformId: 1,
      platformCommentId: "tw_c1",
      parentCommentId: null,
      authorPlatformUserId: "fan1",
      authorDisplayName: "Fan One",
      body: "Great post!",
      isOwnReply: false,
      status: "synced",
      platformCreatedAt: new Date(),
      syncedAt: new Date(),
    });

    const comments = await service.getComments("p1");
    expect(comments).toHaveLength(1);
    expect(comments[0].body).toBe("Great post!");
  });

  it("supports multiple platforms transparently via the same method", async () => {
    const { repo, service } = makeService();
    repo.seedPost({
      id: "p-ig",
      platformId: 2,
      platformPostId: "ig_1",
      userId: "u1",
      publishedAt: new Date(),
    });
    repo.seedPost({
      id: "p-li",
      platformId: 3,
      platformPostId: "li_1",
      userId: "u1",
      publishedAt: new Date(),
    });

    // Should not throw for either platform, proving the adapter factory
    // resolves correctly regardless of which platform the post belongs to.
    await expect(
      service.getComments("p-ig", { forceRefresh: true }),
    ).resolves.toBeDefined();
    await expect(
      service.getComments("p-li", { forceRefresh: true }),
    ).resolves.toBeDefined();
  });
});

describe("CommentService.replyToComment", () => {
  it("throws NotFoundError when the parent comment does not exist", async () => {
    const { service } = makeService();
    await expect(
      service.replyToComment("missing", "hi"),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("rejects replying to a comment that has not itself synced to the platform", async () => {
    const { repo, service } = makeService();
    repo.seedPost({
      id: "p1",
      platformId: 1,
      platformPostId: "tw_123",
      userId: "u1",
      publishedAt: new Date(),
    });
    repo.seedComment({
      id: "c-unsynced",
      postId: "p1",
      platformId: 1,
      platformCommentId: null,
      parentCommentId: null,
      authorPlatformUserId: "org-bot",
      authorDisplayName: "Org User",
      body: "pending",
      isOwnReply: true,
      status: "pending_reply",
      platformCreatedAt: null,
      syncedAt: new Date(),
    });

    await expect(service.replyToComment("c-unsynced", "hi")).rejects.toThrow(
      /not been synced/,
    );
    await expect(
      service.replyToComment("c-unsynced", "hi"),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("marks the reply synced after a successful platform call", async () => {
    const { repo, service } = makeService();
    repo.seedPost({
      id: "p1",
      platformId: 1,
      platformPostId: "tw_123",
      userId: "u1",
      publishedAt: new Date(),
    });
    repo.seedComment({
      id: "c1",
      postId: "p1",
      platformId: 1,
      platformCommentId: "tw_c1",
      parentCommentId: null,
      authorPlatformUserId: "fan1",
      authorDisplayName: "Fan One",
      body: "Nice!",
      isOwnReply: false,
      status: "synced",
      platformCreatedAt: new Date(),
      syncedAt: new Date(),
    });

    const reply = await service.replyToComment("c1", "Thank you!");

    expect(reply.status).toBe("synced");
    expect(reply.isOwnReply).toBe(true);
    expect(reply.parentCommentId).toBe("c1");
    expect(reply.body).toBe("Thank you!");
    expect(reply.platformCommentId).not.toBeNull();
  });

  it("marks the reply failed when the platform call fails with a non-retryable error", async () => {
    // Empty token makes every stub adapter throw a non-retryable PlatformApiError.
    const { repo, service } = makeService(new FakeAccessTokenProvider(""));
    repo.seedPost({
      id: "p1",
      platformId: 1,
      platformPostId: "tw_123",
      userId: "u1",
      publishedAt: new Date(),
    });
    repo.seedComment({
      id: "c1",
      postId: "p1",
      platformId: 1,
      platformCommentId: "tw_c1",
      parentCommentId: null,
      authorPlatformUserId: "fan1",
      authorDisplayName: "Fan One",
      body: "Nice!",
      isOwnReply: false,
      status: "synced",
      platformCreatedAt: new Date(),
      syncedAt: new Date(),
    });

    const reply = await service.replyToComment("c1", "Thank you!");

    expect(reply.status).toBe("failed");
  });
});
