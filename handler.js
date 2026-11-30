import {
  createLambdaFunction,
  createProbot,
  ProbotOctokit,
} from "@probot/adapter-aws-lambda-serverless";

import appFn from "./app.js";
import { loadProbotEnv } from "./credentials.js";

const Octokit = ProbotOctokit.defaults({
  userAgent: "emergency-pull-request-probot-app",
  request: {
    headers: {
      "X-GitHub-Api-Version": "2026-03-10",
    },
  },
});

let lambdaFunction;

export async function webhooks(event, context) {
  if (!lambdaFunction) {
    lambdaFunction = loadProbotEnv()
      .then((env) => createLambdaFunction(appFn, {
        probot: createProbot({ env, overrides: { Octokit } }),
      }))
      .catch((error) => {
        lambdaFunction = undefined;
        throw error;
      });
  }

  return (await lambdaFunction)(event, context);
}
