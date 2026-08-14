import { PlatformCommentProvider } from "../PlatformCommentProvider";
import { PlatformComment, PlatformApiError } from "../../types";

/**
 * Instagram Graph API implementation (stubbed — see TwitterCommentProvider
 * for the note on why network calls are simulated in this exercise).
 *
 * Notable platform difference this adapter has to absorb: Instagram's Graph
 * API returns comments and their replies as separate nested collections
 * (a comment has a `.replies` array) rather than a flat list with parent
 * pointers like Twitter. This adapter flattens that into the same
 * PlatformComment[] shape the rest of the system expects, so CommentService
 * never has to know about this difference.
 */
export class InstagramCommentProvider implements PlatformCommentProvider {
  constructor(private readonly accessToken: string) {}

  async fetchComments(platformPostId: string): Promise<PlatformComment[]> {
    const raw = await this.callInstagramApi(
      "GET",
      `/${platformPostId}/comments?fields=id,username,text,timestamp,replies`,
    );

    const flattened: PlatformComment[] = [];
    for (const c of raw) {
      flattened.push({
        platformCommentId: c.id,
        authorPlatformUserId: c.username,
        authorDisplayName: c.username,
        body: c.text,
        createdAt: new Date(c.timestamp),
        parentPlatformCommentId: null,
      });
      for (const reply of c.replies?.data ?? []) {
        flattened.push({
          platformCommentId: reply.id,
          authorPlatformUserId: reply.username,
          authorDisplayName: reply.username,
          body: reply.text,
          createdAt: new Date(reply.timestamp),
          parentPlatformCommentId: c.id,
        });
      }
    }
    return flattened;
  }

  async postReply(
    platformCommentId: string,
    body: string,
  ): Promise<PlatformComment> {
    const raw = await this.callInstagramApi(
      "POST",
      `/${platformCommentId}/replies`,
      { message: body },
    );
    return {
      platformCommentId: raw.id,
      authorPlatformUserId: "org-bot",
      authorDisplayName: "Org User",
      body,
      createdAt: new Date(),
      parentPlatformCommentId: platformCommentId,
    };
  }

  private async callInstagramApi(
    method: string,
    path: string,
    payload?: unknown,
  ): Promise<any> {
    if (!this.accessToken) {
      throw new PlatformApiError(
        "instagram",
        false,
        "Missing Instagram access token",
      );
    }
    if (method === "GET") {
      return [];
    }
    return { id: `ig_${Date.now()}` };
  }
}
