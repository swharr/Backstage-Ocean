# Testing the Backstage Spot Ocean Provider

## Quick Start

1. **Set up your Spot API credentials:**
   ```bash
   cp examples/.env.example examples/.env
   # Edit .env with your Spot account ID and API token
   ```

2. **Run the integration test:**
   ```bash
   npm run test:integration
   ```

## What the Test Does

The integration test will:
- Connect to the Spot Ocean API using your credentials
- List all Ocean clusters in your account
- Fetch launch specifications for each cluster
- List all Elastigroups
- Display the results in a formatted output

## Integration with Backstage

To use this provider in your Backstage instance:

1. Install the package:
   ```bash
   npm install @backstage/plugin-catalog-backend-module-spot-ocean
   ```

2. Add to your backend in `packages/backend/src/index.ts`:
   ```typescript
   import { catalogModuleSpotOceanEntityProvider } from '@backstage/plugin-catalog-backend-module-spot-ocean';
   
   const backend = createBackend();
   backend.add(catalogModuleSpotOceanEntityProvider);
   ```

3. Configure in `app-config.yaml`:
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
   ```

## Entities Created

The provider creates the following Backstage entities:

- **Ocean Clusters**: Resource entities with type `spot-ocean-cluster`
- **Launch Specs**: Resource entities with type `spot-ocean-launch-spec`
- **Elastigroups**: Resource entities with type `spot-elastigroup`

Each entity includes:
- Metadata with Spot-specific annotations
- Relationships to related entities
- Tags for filtering and search