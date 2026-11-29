import { Pool } from "pg";

// One shared pool instead of opening (and tearing down) a new pool for every
// deleted conversation.
let pool: Pool | null = null;

const getPool = () => {
  if (!pool) {
    pool = new Pool({ connectionString: process.env.THREADS_DB_URL, max: 3 });
  }
  return pool;
};

export async function deleteLangGraphThread(threadId: string) {
  if (!threadId) {
    throw new Error("threadId is required to delete LangGraph thread");
  }

  const client = await getPool().connect();

  try {
    await client.query("BEGIN");

    await client.query(`DELETE FROM checkpoint_writes WHERE thread_id = $1`, [
      threadId,
    ]);

    await client.query(`DELETE FROM checkpoint_blobs WHERE thread_id = $1`, [
      threadId,
    ]);

    await client.query(`DELETE FROM checkpoints WHERE thread_id = $1`, [
      threadId,
    ]);

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
