import { PlatformCommentProvider } from "../PlatformCommentProvider";
import { PlatformComment, PlatformApiError } from "../../types";

/**
 * LinkedIn implementation (stubbed).
 *
 * Notable platform difference: LinkedIn's comment API does not support
 * replying directly to a specific comment via a simple endpoint the way
 * Twitter/Instagram do — replies are posted as new comments on the parent
 * *post* with a `parentComment` URN reference. postReply() below models
 * that: it needs the platformPostId as well as the comment being replied to,
 * so unlike the other adapters this one is constructed per-post rather than
 * being fully generic. This is documented as an assumption in the README.
 */
export class LinkedInCommentProvider implements PlatformCommentProvider {
  constructor(
    private readonly accessToken: string,
    private readonly platformPostId: string,
  ) {}

  async fetchComments(platformPostId: string): Promise<PlatformComment[]> {
    const raw = await this.callLinkedInApi(
      "GET",
      `/socialActions/${platformPostId}/comments`,
    );
    return raw.map((r: any) => ({
      platformCommentId: r.id,
      authorPlatformUserId: r.actor,
      authorDisplayName: r.actorName,
      body: r.message.text,
      createdAt: new Date(r.created.time),
      parentPlatformCommentId: r.parentComment ?? null,
    }));
  }

  async postReply(
    platformCommentId: string,
    body: string,
  ): Promise<PlatformComment> {
    const raw = await this.callLinkedInApi(
      "POST",
      `/socialActions/${this.platformPostId}/comments`,
      {
        message: { text: body },
        parentComment: platformCommentId,
      },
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

  private async callLinkedInApi(
    method: string,
    path: string,
    payload?: unknown,
  ): Promise<any> {
    if (!this.accessToken) {
      throw new PlatformApiError(
        "linkedin",
        false,
        "Missing LinkedIn access token",
      );
    }
    if (method === "GET") {
      return [];
    }
    return { id: `li_${Date.now()}` };
  }
}
