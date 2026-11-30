import { run } from "@probot/adapter-aws-lambda-serverless";
import dotenv from "dotenv";
import { loadProbotEnv } from "./credentials.js";

dotenv.config({ quiet: true });

loadProbotEnv()
  .then((env) => run(process.argv, { env }))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
