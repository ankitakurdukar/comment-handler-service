import { PlatformCommentProvider } from "./PlatformCommentProvider";
import { TwitterCommentProvider } from "./platforms/TwitterCommentProvider";
import { InstagramCommentProvider } from "./platforms/InstagramCommentProvider";
import { LinkedInCommentProvider } from "./platforms/LinkedInCommentProvider";
import { PlatformSlug } from "../types";

/**
 * Central place that knows how to construct the right adapter for a
 * platform. Adding platform #5 means: write the adapter class, add one
 * case here. Nothing else in the codebase changes.
 *
 * accessToken retrieval is stubbed as a parameter here; in production this
 * factory would pull the account's OAuth token from a TokenStore keyed by
 * userId + platform, refreshing it if expired.
 */
export class PlatformAdapterFactory {
  static create(
    platform: PlatformSlug,
    accessToken: string,
    platformPostId: string,
  ): PlatformCommentProvider {
    switch (platform) {
      case "twitter":
        return new TwitterCommentProvider(accessToken);
      case "instagram":
        return new InstagramCommentProvider(accessToken);
      case "linkedin":
        return new LinkedInCommentProvider(accessToken, platformPostId);
      case "facebook":
        // Facebook's Graph API comment endpoints are nearly identical to
        // Instagram's (same parent company, same Graph API family), so it
        // reuses that adapter rather than duplicating it. If behavior
        // diverges later, this is a one-line change to split it out.
        return new InstagramCommentProvider(accessToken);
      default: {
        const _exhaustive: never = platform;
        throw new Error(`Unsupported platform: ${platform}`);
      }
    }
  }
}
