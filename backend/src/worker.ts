import axios from "axios";

const WORKER_ID = "a68433bc-c223-42cf-95d9-a87b86631724";
const WORKER_NAME = "Worker-2";
const API = "http://localhost:5000";

async function heartbeat() {
  try {
    await axios.patch(
      `${API}/api/workers/${WORKER_ID}/heartbeat`
    );

    console.log(`${WORKER_NAME}: heartbeat sent`);
  } catch (error) {
    console.error(`${WORKER_NAME}: heartbeat failed`);
  }
}

async function startWorker() {
  console.log(`${WORKER_NAME} started`);

  await axios.patch(
    `${API}/api/workers/${WORKER_ID}/status`,
    {
      status: "IDLE"
    }
  );

  await heartbeat();

  setInterval(heartbeat, 5000);
}

startWorker();
