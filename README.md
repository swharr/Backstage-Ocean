# Backstage Spot Ocean Entity Provider

A Backstage catalog provider that ingests Spot Ocean resources (Ocean clusters, Launch Specs, and Elastigroups) into the Backstage catalog.

## Features

- Discovers and imports Spot Ocean Kubernetes clusters
- Imports Launch Specifications associated with Ocean clusters
- Imports Elastigroups
- Automatic synchronization with configurable refresh intervals
- Full TypeScript support

## Installation

```bash
npm install @backstage/plugin-catalog-backend-module-spot-ocean
```

## Configuration

Add the provider to your Backstage backend configuration:

```yaml
catalog:
  providers:
    spotOcean:
      - id: production
        baseUrl: https://api.spotinst.io
        accountId: ${SPOT_ACCOUNT_ID}
        token: ${SPOT_API_TOKEN}
        schedule:
          frequency:
            minutes: 30
          timeout:
            minutes: 10
          initialDelay:
            seconds: 15
```

### Configuration Options

- `id`: Unique identifier for this provider instance
- `baseUrl`: Spot API base URL (default: https://api.spotinst.io)
- `accountId`: Your Spot account ID
- `token`: Spot API authentication token
- `schedule`: (Optional) Automatic refresh configuration
  - `frequency`: How often to refresh (in minutes)
  - `timeout`: Maximum time for a refresh operation (in minutes)
  - `initialDelay`: Delay before first refresh (in seconds)

## Backend Setup

Add the provider to your backend:

```typescript
// packages/backend/src/index.ts
import { catalogModuleSpotOceanEntityProvider } from '@backstage/plugin-catalog-backend-module-spot-ocean';

const backend = createBackend();
// ... other modules
backend.add(catalogModuleSpotOceanEntityProvider);
```

## Entity Types

The provider creates the following entity types:

### Ocean Clusters
- Kind: `Resource`
- Type: `spot-ocean-cluster`
- Contains cluster configuration and metadata

### Launch Specifications
- Kind: `Resource`
- Type: `spot-ocean-launch-spec`
- Linked to their parent Ocean cluster

### Elastigroups
- Kind: `Resource`
- Type: `spot-elastigroup`
- Standalone EC2 Auto Scaling groups

## Development

```bash
# Install dependencies
npm install

# Build the project
npm run build

# Run tests
npm test

# Run linting
npm run lint
```

## API Reference

### SpotOceanClient

The client handles all communication with the Spot API:

```typescript
const client = new SpotOceanClient(config, logger);

// Get all Ocean clusters
const clusters = await client.getOceanClusters();

// Get specific cluster
const cluster = await client.getOceanCluster('o-12345');

// Get launch specs for a cluster
const specs = await client.getLaunchSpecs('o-12345');

// Get all Elastigroups
const groups = await client.getElastigroups();
```

### SpotOceanEntityProvider

The entity provider handles the Backstage catalog integration:

```typescript
const provider = SpotOceanEntityProvider.fromConfig(config, {
  discovery,
  logger,
  scheduler,
  schedule,
});
```

## License

Apache 2.0