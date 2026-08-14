import { Pool } from "pg";
import { buildApp } from "./app";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const app = buildApp(pool);

const port = process.env.PORT ? Number(process.env.PORT) : 3000;
app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`Comment handler service listening on :${port}`);
});
