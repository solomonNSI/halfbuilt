import { createApp } from "./app";
import { env } from "./env";
import { startBackgroundJobs } from "./jobs";

const app = createApp();
app.listen(env.PORT, () => {
  console.log(`halfbuilt api on :${env.PORT} (${env.NODE_ENV})`);
  startBackgroundJobs();
});
