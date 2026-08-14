import { PlatformCommentProvider } from "../PlatformCommentProvider";
import { PlatformComment, PlatformApiError } from "../../types";

/**
 * Twitter/X implementation.
 *
 * NOTE: this is a stub — I don't have real Twitter API credentials for this
 * exercise, so `callTwitterApi` simulates a network call. In production this
 * would use the account's stored OAuth2 token (fetched via an injected
 * TokenStore, not shown here) and call the real "Manage Tweets" /
 * conversation endpoints. The shape of this class — constructor takes
 * per-account credentials, methods return normalized PlatformComment[] — is
 * what would stay the same; only callTwitterApi's internals would change.
 */
export class TwitterCommentProvider implements PlatformCommentProvider {
  constructor(private readonly accessToken: string) {}

  async fetchComments(platformPostId: string): Promise<PlatformComment[]> {
    const raw = await this.callTwitterApi(
      "GET",
      `/2/tweets/${platformPostId}/replies`,
    );
    return raw.map((r: any) => ({
      platformCommentId: r.id,
      authorPlatformUserId: r.author_id,
      authorDisplayName: r.author_name,
      body: r.text,
      createdAt: new Date(r.created_at),
      parentPlatformCommentId: r.in_reply_to_tweet_id ?? null,
    }));
  }

  async postReply(
    platformCommentId: string,
    body: string,
  ): Promise<PlatformComment> {
    const raw = await this.callTwitterApi("POST", `/2/tweets`, {
      text: body,
      reply: { in_reply_to_tweet_id: platformCommentId },
    });
    return {
      platformCommentId: raw.id,
      authorPlatformUserId: raw.author_id,
      authorDisplayName: raw.author_name,
      body: raw.text,
      createdAt: new Date(raw.created_at),
      parentPlatformCommentId: platformCommentId,
    };
  }

  // --- simulated network layer ---
  private async callTwitterApi(
    method: string,
    path: string,
    payload?: unknown,
  ): Promise<any> {
    // Simulated failure mode for demonstration: a real implementation would
    // hit rate limits (429) or transient 5xxs here and needs to surface them
    // as PlatformApiError(retryable=true) so CommentService can decide to retry.
    if (!this.accessToken) {
      throw new PlatformApiError(
        "twitter",
        false,
        "Missing Twitter access token",
      );
    }
    if (method === "GET") {
      return [];
    }
    return {
      id: `tw_${Date.now()}`,
      author_id: "org-bot",
      author_name: "Org User",
      text: (payload as any)?.text ?? "",
      created_at: new Date().toISOString(),
    };
  }
}
