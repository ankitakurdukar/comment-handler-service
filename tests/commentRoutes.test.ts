import express from "express";
import request from "supertest";
import { buildCommentsRouter } from "../src/routes/comments.routes";
import {
  CommentService,
  ConflictError,
  NotFoundError,
} from "../src/services/CommentService";
import { Comment } from "../src/types";

// The routes only translate service results into HTTP responses, so these
// tests use a stub service and check the status codes.
function appWith(replyToComment: (id: string, body: string) => Promise<Comment>) {
  const service = { replyToComment } as unknown as CommentService;
  const app = express();
  app.use(express.json());
  app.use("/api", buildCommentsRouter(service));
  return app;
}

const reply = (status: Comment["status"]) => ({ status }) as Comment;

describe("POST /api/comments/:commentId/replies", () => {
  it("returns 201 when the reply was posted to the platform", async () => {
    const res = await request(appWith(async () => reply("synced")))
      .post("/api/comments/c1/replies")
      .send({ body: "Thanks!" });
    expect(res.status).toBe(201);
  });

  it("returns 202 when the reply is kept as pending for a retry", async () => {
    const res = await request(appWith(async () => reply("pending_reply")))
      .post("/api/comments/c1/replies")
      .send({ body: "Thanks!" });
    expect(res.status).toBe(202);
  });

  it("returns 502 when the platform rejected the reply", async () => {
    const res = await request(appWith(async () => reply("failed")))
      .post("/api/comments/c1/replies")
      .send({ body: "Thanks!" });
    expect(res.status).toBe(502);
  });

  it("returns 404 for an unknown comment", async () => {
    const res = await request(
      appWith(async () => {
        throw new NotFoundError("Comment missing not found");
      }),
    )
      .post("/api/comments/missing/replies")
      .send({ body: "Thanks!" });
    expect(res.status).toBe(404);
  });

  it("returns 409 when the parent comment hasn't synced to its platform yet", async () => {
    const res = await request(
      appWith(async () => {
        throw new ConflictError("Comment c1 has not been synced to its platform yet");
      }),
    )
      .post("/api/comments/c1/replies")
      .send({ body: "Thanks!" });
    expect(res.status).toBe(409);
  });

  it("returns 400 for an empty body", async () => {
    const res = await request(appWith(async () => reply("synced")))
      .post("/api/comments/c1/replies")
      .send({ body: "   " });
    expect(res.status).toBe(400);
  });
});
