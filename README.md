# Emergency PR GitHub App

This project is a probot app deploying to [AWS Lambda](https://aws.amazon.com/lambda/) using [aws sam](https://aws.amazon.com/serverless/sam/). The purpose of this app is to provide a way for developers to bypass approval and checks in order to merge an emergency change to the protected main branch while ensuring that this bypass doesn't go unnoticed by creating an issue and/or slack notification.

The app listens for [Pull Request events](https://docs.github.com/en/developers/webhooks-and-events/events/github-event-types#pullrequestevent) where action=`labeled` and can do 4 things:
1. Approve an emergency PR
1. Merge the emergency PR, bypassing approvals and checks
1. Create an issue to audit the emergency PR
1. Send notification via slack

Each of the above can be toggled on or off using the following environment variables which are meant to be self explanatory:
`APPROVE_PR, MERGE_PR, CREATE_ISSUE, SLACK_NOTIFY`
Setting each of the above to `true` will enable the feature. Any other value will disable the feature.

To configure the emergency label this app is looking for, set `EMERGENCY_LABEL` env var.

The issue this app will create can be configured by setting the `ISSUE_TITLE`, and `ISSUE_BODY_FILE`. The `ISSUE_BODY_FILE` is a markdown file used to create the issue. The # in that file will be replaced with a link to the PR and display the PR#. That link will look like this...  
[#19](https://github.com/robandpdx-volcano/superbigmono/pull/19)

The slack notification can be configured by setting the `SLACK_MESSAGE_FILE`. There are some dynamic replacements in this file that occur before the message is sent:
 - `#pr` is replaced with the url to the pull request
 - `#l` is replaced with the label configured in `EMERGENCY_LABEL`
 - `#i` is replaced with the url to the issue created, if issue creation is enabled
## Environment setup
### Create GitHub App
Create the GH App in your org or repo. Define a client secrent. Generate a private key.
#### Grant repository permissions
Set Contents access to `Read & write`  
Set Issues access to `Read & write`  
Set Pull Requests access to `Read & write`  
#### Grant organization permissions
Set members access to `Read-only`
#### Subscripe to events
Check `Issues`  
Check `Issue comment`  
Check `Pull request`

#### Allow app to bypass branch protection
If you want the app to merge the emergency PR, and have configured "Require status checks to pass before merging" in your branch protection rule, you will need to allow the app to bypass branch protection.

If you want the app to merge the emergency PR, and have configured "Restrict who can push to matching branches" in your branch projection rule, you will need to allow the app push access to the matching branches.

Once you have the bot user setup and the GitHub app configured you are ready to deploy!

### Create a Slack App
1. Navigate to your slack workspace `https://<workspace-name>.slack.com/home`
1. In the menu on the left, under `Other`, click the `API` link
1. Click `Create an app`
1. Create the app using the manifest file emergency-pr-manifest.yml
## Deployment
Get the following details about your GitHub app:
- `APP_ID`
- `WEBHOOK_SECRET`
- `PRIVATE_KEY` (base64 encoded)

You will need to base64 encode the private key.

### GitHub App credentials in AWS Secrets Manager

Create and manage a secret separately from this stack, in the same AWS account and
region as the Lambda function. Use the default Secrets Manager encryption key
(`aws/secretsmanager`) and store a plaintext JSON object with these string fields:

```json
{
  "APP_ID": "123456",
  "WEBHOOK_SECRET": "<your webhook secret>",
  "PRIVATE_KEY": "<your base64-encoded private key>"
}
```

The app also accepts PEM private keys, including escaped newlines, as it does for
local environment variables. Do not commit the secret contents to this repository.
The stack neither creates nor deletes this externally managed secret.

During `sam deploy --guided`, provide the secret's full ARN for
`githubAppSecretArn`. Lambda receives only `GITHUB_APP_SECRET_ARN`, not the three
credential values. Its execution role can call `secretsmanager:GetSecretValue`
only for that secret. A secret encrypted with a customer-managed KMS key also
requires `kms:Decrypt` on that key in the execution role and permission in the key
policy; this is not included in the template.

Credential resolution is the same for Lambda and local startup:

1. Use each non-empty `APP_ID`, `WEBHOOK_SECRET`, and `PRIVATE_KEY` environment
   variable when provided.
2. If any are missing and `GITHUB_APP_SECRET_ARN` is set, fetch the secret once and
   fill only the missing values. If all three are present, no AWS request is made.
3. If no secret ARN is set, preserve Probot's existing environment-based startup
   and local GitHub App registration flow.

AWS lookup failures, invalid JSON, and missing or invalid required secret fields
fail startup/invocation rather than falling back silently. Secret values are not
written to `process.env`. Lambda caches the initialized app across warm
invocations; after rotating credentials, recycle the Lambda execution
environments (for example, deploy a new function version) to load the new values.

When updating an existing deployment, remove the old `githubAppId`,
`githubWebhookSecret`, and `githubPrivateKey` parameter overrides from your local
`samconfig.toml` and replace them with `githubAppSecretArn`. Remove any copies of
the old values from local deployment configuration and rotate credentials if they
were previously exposed.

### Other deployment settings

Get the following details about your Slack app:
- `SLACK_BOT_TOKEN`

Also go find the `SLACK_CHANNEL_ID` for the channel you want to send notifications to.  
You will need to configure the contents of the slack message by setting value of `SLACK_MESSAGE_FILE` and editing the contents of that file.

You will need to decide the label that this app looks for, the contents of the issue, and the assignee of the issue:
- `EMERGENCY_LABEL`  This is the label that indicates an emergency PR
- `ISSUE_TITLE`  This is the title of the issue created
- `ISSUE_BODY_FILE`  This is the file containing the body of the issue created
- `ISSUE_ASSIGNEES`  This is a comma separated list of the issue assignees

Optionally, you can define a team name in the `AUTHORIZED_TEAM` variable. The app will consider members of this team authorized to use this app. The app will add a comment on the PR if an user who is not a member of this team attemps to do any of the following:  
- Opens a PR with the `TRIGGER_STRING` in the body  
- Adds a PR comment with the `TRIGGER_STRING` in the body  
- Adds the `EMERGENCY_LABEL` to a PR  

The comment will read:  
```
@username is not authorized to apply the emergency label.
```

This app's own bot login is automatically allowlisted (the app detects it via the GitHub App self-introspection API). This keeps the trigger flow working: when the app applies the emergency label, the subsequent `pull_request.labeled` event re-enters with the app's bot as the sender, and the authorization check accepts it. Other bots in the org (Dependabot, Renovate, etc.) are *not* allowlisted and cannot be added to `AUTHORIZED_TEAM` (GitHub teams contain user accounts only, not bot identities). If you need a specific external bot to be authorized, that would require a separate allowlist mechanism — none exists today.

To make the emergency label permanent set `EMERGENCY_LABEL_PERMANENT` to true. Doing this will cause the app to reapply the emergency label if it is removed.
To trigger the label (and therefore everything configured) set `TRIGGER_STRING` to the value you want the app to look for in PRs and PR comments.

1. Setup your aws cli creds
1. set your aws profile by running `export AWS_PROFILE=<profile>`
1. run `sam build`
1. run `sam deploy --guided`
You will be prompted for the GitHub App secret ARN and the other configuration
values above. Do not pass GitHub App credential values as SAM parameters.

Subsequent deploys to the same stack to the default environment...
1. run `sam build`
1. run `sam deploy`

## Local setup

Use Node.js 24 or later, matching the Lambda, Docker, and CI runtimes. Install dependencies:

```
npm install
```

Copy .env-sample to .env and fill in the environment variables as needed. See above.
Keep `APP_ID`, `WEBHOOK_SECRET`, and `PRIVATE_KEY` in `.env` for normal local
development; AWS credentials are not required. To use Secrets Manager locally
instead, leave the credentials you want to load empty, set `GITHUB_APP_SECRET_ARN`
and `AWS_REGION`, and configure an AWS profile or other SDK-supported credentials
with permission to read the secret.

Start the server

```
npm start
```

Local startup uses the Probot runner provided by the Lambda adapter.

Follow the instructions to register a new GitHub app.

## Docker

```sh
# 1. Run npm install
npm install

# 2. Build container
docker build -t emergency-pull-request .

# 3. Srouce your .env file
export $(cat .env | xargs)

# 3. Start container
docker run \
    -e APP_ID=$APP_ID \
    -e PRIVATE_KEY=$PRIVATE_KEY \
    -e WEBHOOK_SECRET=$WEBHOOK_SECRET \
    -e APPROVE_PR=$APPROVE_PR \
    -e CREATE_ISSUE=$CREATE_ISSUE \
    -e MERGE_PR=$MERGE_PR \
    -e ISSUE_TITLE=$ISSUE_TITLE \
    -e ISSUE_BODY_FILE=$ISSUE_BODY_FILE \
    -e ISSUE_ASSIGNEES=$ISSUE_ASSIGNEES \
    -e EMERGENCY_LABEL=$EMERGENCY_LABEL \
    emergency-pull-request
```

## Debugging locally
There are two options to debug locally.

### Debug via unit tests
Run `npm test` to run the uvu suites and write coverage reports to `coverage/`.
To debug the tests, select `Run tests` from the VS Code `RUN AND DEBUG` menu.

### Debug by launching probot locally and sending it a payload 

1. Point your GitHub app to your local using something like smee.io
1. Copy .env-sample to .env and populate with values specific for your GitHub app. For the `PRIVATE_KEY` replace newlines with `\\n` to make the string value a single line.
1. From the VSCode `RUN AND DEBUG` menu select `Launch Probot` and click the green arrow to start debugging.

## License

[ISC](LICENSE)
