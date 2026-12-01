# Northstar — Azure Cosmos DB team task board starter

A team task board for [Azure App Service Builder](https://builder.appservice.azure.com/docs/) with a static frontend and one Node.js API. Create, edit, move, and delete tasks across **To do**, **In progress**, and **Done**. Tasks are shared across browsers through Azure Cosmos DB for NoSQL. The Node.js API uses the app's system-assigned managed identity; the browser never talks directly to Cosmos DB.

![Northstar shared task board with five fictional tasks across three columns](docs/task-board.png)

Use synthetic data only. Keep [visitor authentication](https://builder.appservice.azure.com/docs/guides/authentication/) on and restrict access to your intended test audience. Anyone allowed into the app can change or delete any task: the sample has no board-level or per-user authorization. For a database-free board with local-only storage, use the [standalone version](https://github.com/AzureAppService/app-service-builder-task-board).

## Prerequisites

- Git, Node.js 24 and npm; Azure CLI and the Builder CLI for command-line steps.
- An Azure test subscription and a [supported Builder region](https://builder.appservice.azure.com/docs/resources/regions/) such as West US 2. You'll need permission to create the app and Cosmos DB account and to manage Cosmos DB for NoSQL data-plane role assignments.
- An Entra account permitted to access the Builder app and seed the dedicated container. Backing services are billed separately; check [Builder costs](https://builder.appservice.azure.com/docs/resources/cost/) and [Cosmos DB pricing](https://azure.microsoft.com/pricing/details/cosmos-db/).

## Run locally

```bash
git clone https://github.com/AzureAppService/app-service-builder-task-board-cosmosdb.git
cd app-service-builder-task-board-cosmosdb
npm ci
npm test
npm start
```

Open `http://127.0.0.1:8080`. Without `COSMOS_ENDPOINT`, the board shows a setup message and `/api/health` still returns HTTP 200. Health proves the API process is running, not that it can read or write Cosmos DB. Stop this process before running the connected local app.

## Deploy to App Service Builder

### Builder Portal

1. Fork the sample. In the [Builder Portal](https://builder.appservice.azure.com/), select **Create > Let Builder handle it**, authorize the Builder GitHub App for your fork, and select the fork and branch. Use the repository root.
2. Select your test subscription, resource group and region, then **Create and deploy**. Wait for success in **Versions** and verify `/api/health` at the runtime URL from **Overview**.
3. In **Identity**, turn **System assigned** on and select **Save and deploy**. After deployment completes, copy the app identity's **principal (object) ID**. This is separate from visitor authentication.

### Builder CLI

Sign in to Builder and Azure CLI using `builder login` and `az login`. Use a new tutorial resource group and a unique app name. From the sample root:

```bash
SUBSCRIPTION='<test subscription ID>'
GROUP='<new test resource group name>'
APP='<unique task board app name>'
REGION='westus2'

az group create --subscription "$SUBSCRIPTION" --name "$GROUP" --location "$REGION"
builder manifest validate .
builder app create --subscription "$SUBSCRIPTION" --resource-group "$GROUP" --location "$REGION" --name "$APP" --assign-identity '[system]' --yes
zip -r task-board-cosmosdb.zip builder.yaml package.json package-lock.json ./*.mjs public
builder app deploy --subscription "$SUBSCRIPTION" --resource-group "$GROUP" --name "$APP" \
  --source-archive ./task-board-cosmosdb.zip --manifest ./builder.yaml
builder app identity show --subscription "$SUBSCRIPTION" --resource-group "$GROUP" --name "$APP"
builder app show --subscription "$SUBSCRIPTION" --resource-group "$GROUP" --name "$APP"
```

Record the identity's `principalId` and open the runtime URL. The manifest at the ZIP root and the file passed to `--manifest` must be byte-identical. Alternatively, deploy a clean checkout with `--source .` in place of `--source-archive` and `--manifest`. Use a checkout without `node_modules` to avoid packaging installed dependencies.

## Connect after deployment

### 1. Provision Cosmos DB for NoSQL

Create a dedicated Azure Cosmos DB **for NoSQL** account. Use a single region and **Serverless** capacity for the sample. The Builder preview cannot reach a private endpoint. Use a public endpoint on this dedicated sample account only if your organization's policy permits it. Disable local/key authentication; Entra authorization still applies over the public endpoint. Do not relax the network settings of an existing shared account.

In the Azure portal, create the account in the tutorial resource group, then use **Data Explorer** to create database `northstar` and container `tasks` with partition key `/id`. If the portal can't create the container with local authentication disabled, use the management-plane CLI below. Do not enable keys for the sample.

```bash
COSMOS='<globally unique lowercase Cosmos account name>'
APP_PRINCIPAL='<Builder system-assigned identity principal ID>'

az cosmosdb create --subscription "$SUBSCRIPTION" --resource-group "$GROUP" \
  --name "$COSMOS" --locations regionName="$REGION" --capabilities EnableServerless \
  --disable-local-auth true
az cosmosdb sql database create --subscription "$SUBSCRIPTION" --resource-group "$GROUP" \
  --account-name "$COSMOS" --name northstar
az cosmosdb sql container create --subscription "$SUBSCRIPTION" --resource-group "$GROUP" \
  --account-name "$COSMOS" --database-name northstar --name tasks --partition-key-path /id
```

### 2. Grant container access and seed fictional tasks

Assign **Cosmos DB Built-in Data Contributor** to the app identity at the container scope. This is a [Cosmos DB data-plane role](https://learn.microsoft.com/azure/cosmos-db/nosql/how-to-connect-role-based-access-control), not an IAM Contributor role. The CLI works for either provisioning path:

```bash
ROLE='00000000-0000-0000-0000-000000000002'
SCOPE='/dbs/northstar/colls/tasks'
az cosmosdb sql role assignment create --subscription "$SUBSCRIPTION" --resource-group "$GROUP" \
  --account-name "$COSMOS" --scope "$SCOPE" --role-definition-id "$ROLE" \
  --principal-id "$APP_PRINCIPAL"
```

To seed, use an Entra user with this same container-scoped data role. If you don't already have access, assign it to your CLI user temporarily. From the sample root, with `npm ci` already run:

```bash
COSMOS_ENDPOINT="$(az cosmosdb show --subscription "$SUBSCRIPTION" --resource-group "$GROUP" \
  --name "$COSMOS" --query documentEndpoint --output tsv)"
SEED_PRINCIPAL="$(az ad signed-in-user show --query id --output tsv)"
SEED_ASSIGNMENT="$(az cosmosdb sql role assignment create --subscription "$SUBSCRIPTION" \
  --resource-group "$GROUP" --account-name "$COSMOS" --scope "$SCOPE" \
  --role-definition-id "$ROLE" --principal-id "$SEED_PRINCIPAL" --query name --output tsv)"

COSMOS_ENDPOINT="$COSMOS_ENDPOINT" npm run seed
```

If a new data role hasn't propagated yet, wait a few minutes and rerun `npm run seed` with `COSMOS_ENDPOINT` set. The script inserts only missing demo IDs: it doesn't overwrite edits or other tasks. It recreates deleted demo tasks. Once finished, remove only the temporary assignment you created (skip if you used a preexisting grant):

```bash
az cosmosdb sql role assignment delete --subscription "$SUBSCRIPTION" --resource-group "$GROUP" \
  --account-name "$COSMOS" --role-assignment-id "$SEED_ASSIGNMENT"
```

### 3. Add the named connection

1. In Builder, open **Architecture > Add connection > Cosmos DB for NoSQL** and select the dedicated account. This is the `cosmosNoSql` connection type.
2. Select **System-assigned managed identity**. Set the following mappings. Don't duplicate them under **Variables**, add keys, or set `COSMOS_USE_AZURE_CLI` in Builder.

   | Connection field | Runtime variable | Value |
   | --- | --- | --- |
   | `endpoint` | `COSMOS_ENDPOINT` | The account's HTTPS document endpoint |
   | `database` | `COSMOS_DATABASE` | `northstar` |
   | `container` | `COSMOS_CONTAINER` | `tasks` |

3. Save the named connection and deploy a new version. For ZIP source, redeploy the original directory or the same ZIP and manifest using the [ZIP configuration-change steps](https://builder.appservice.azure.com/docs/guides/deploy-zip-source/#deploy-configuration-changes). Saving the connection doesn't grant database access, and an older app version retains its original settings.

For a CLI-only setup, use the [Builder ARM connection workflow](https://builder.appservice.azure.com/docs/guides/connect-to-services/) with `jq`. Run this against the new tutorial app after setting `COSMOS_ENDPOINT` above:

```bash
RESOURCE_ID="$(az cosmosdb show --subscription "$SUBSCRIPTION" --resource-group "$GROUP" \
  --name "$COSMOS" --query id --output tsv)"
APP_URL="https://management.azure.com/subscriptions/$SUBSCRIPTION/resourceGroups/$GROUP/providers/Microsoft.Web/builderApps/$APP?api-version=2026-09-01-preview"
CURRENT="$(az rest --method get --url "$APP_URL")"
ETAG="$(jq -er .etag <<<"$CURRENT")"
PATCH="$(jq --arg resource "$RESOURCE_ID" --arg endpoint "$COSMOS_ENDPOINT" '
  {properties:{versionConfiguration:{connections:
    ((.properties.versionConfiguration.connections // [])
    | map(select((.name | ascii_downcase) != "task-board"))
    | . + [{
      name: "task-board", type: "cosmosNoSql", resourceId: $resource,
      managedIdentity: {type: "SystemAssigned"},
      settings: [
        {field: "endpoint", value: $endpoint, environmentVariable: "COSMOS_ENDPOINT"},
        {field: "database", value: "northstar", environmentVariable: "COSMOS_DATABASE"},
        {field: "container", value: "tasks", environmentVariable: "COSMOS_CONTAINER"}
      ]
    }])}}}' <<<"$CURRENT")"
az rest --method patch --url "$APP_URL" --headers "If-Match=$ETAG" --body "$PATCH"
az rest --method get --url "$APP_URL" --query \
  "properties.versionConfiguration.connections[?name=='task-board'].{type:type,identity:managedIdentity.type,fields:settings[].field}"
builder app deploy --subscription "$SUBSCRIPTION" --resource-group "$GROUP" --name "$APP" \
  --source-archive ./task-board-cosmosdb.zip --manifest ./builder.yaml
```

### 4. Verify shared writes

1. Open the hosted board in two separate browser profiles, signing in as authorized visitors. The sample shows the **Cosmos DB** badge and the five seeded cards.
2. In profile A, add a synthetic task. In profile B, choose **Refresh board** and verify it appears. In B, edit the task and choose **Done** from **Column**. Refresh A and verify the edited card appears in **Done**.
3. Delete the test card from A and refresh B to verify it's gone. Changes aren't pushed to other browsers automatically.

If the setup message persists, check the `endpoint` mapping and deploy a new version. If the board can't reach Cosmos DB, check the API runtime logs, the container's partition key, the public endpoint policy, and the data role assignment for the current app principal ID. A successful health response isn't proof of access.

For connected local development, sign in with Azure CLI as an Entra user holding the container-scoped data role and run `COSMOS_ENDPOINT="$COSMOS_ENDPOINT" COSMOS_USE_AZURE_CLI=1 npm start`. Don't reuse the app's identity or add keys locally.

## Clean up your test resources

Delete only the test Builder app and the dedicated Cosmos DB account created for this sample. Deleting the app doesn't delete the Cosmos data. Delete the resource group only if it's dedicated to the tutorial and contains nothing else you need. Never delete or change a shared database account.

## Make it yours

Change the columns and synthetic seed in `public/tasks.mjs` and the theme in `public/styles.css`. The sample reads the whole board on refresh and accepts the last successful edit to a card; add pagination, concurrency controls, and per-user authorization before adapting it for larger or sensitive workloads.
