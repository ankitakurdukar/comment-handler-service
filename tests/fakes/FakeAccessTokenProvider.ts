import { AccessTokenProvider } from "../../src/services/CommentService";
import { PlatformSlug } from "../../src/types";

export class FakeAccessTokenProvider implements AccessTokenProvider {
  constructor(private readonly token: string | null = "fake-token") {}

  async getToken(_userId: string, _platform: PlatformSlug): Promise<string> {
    return this.token ?? "";
  }
}
