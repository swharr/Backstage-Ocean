# Spot Ocean Provider Setup Guide

This guide will help you set up the Spot Ocean provider in a Backstage instance and connect it to a Spot Ocean cluster.

## Prerequisites

- Node.js 18+ and yarn/npm
- A Spot.io account with Ocean clusters
- Backstage CLI installed (`npm install -g @backstage/cli`)

## Step 1: Set Up Backstage Instance

### Option A: Create New Backstage App
```bash
# Create a new Backstage app
npx @backstage/create-app@latest my-backstage-app
cd my-backstage-app

# Install the Spot Ocean provider
yarn add file:../backstage-provider-spot-ocean
```

### Option B: Use Existing Backstage App
```bash
# In your existing Backstage app directory
yarn add file:../backstage-provider-spot-ocean
```

## Step 2: Configure Environment Variables

Create a `.env` file in your Backstage app root:

```env
# Spot.io API Configuration
SPOT_API_TOKEN=your-spot-api-token-here
SPOT_ACCOUNT_ID=your-spot-account-id

# Optional: Enable specific features
SPOT_ENABLE_COST_ATTRIBUTION=true
SPOT_ENABLE_OPTIMIZATION=true
SPOT_ENABLE_MONITORING=true
```

## Step 3: Configure Backstage

### Update `packages/backend/src/index.ts`
```typescript
import { createBackend } from '@backstage/backend-defaults';
import { catalogModuleSpotOceanEntityProvider } from '@tater/backstage-provider-spot-ocean';
import { catalogModuleSpotOceanCostProvider } from '@tater/backstage-provider-spot-ocean';

const backend = createBackend();

// Add catalog modules
backend.add(import('@backstage/plugin-catalog-backend/alpha'));
backend.add(catalogModuleSpotOceanEntityProvider);
backend.add(catalogModuleSpotOceanCostProvider);

backend.start();
```

### Update `app-config.yaml`
```yaml
catalog:
  providers:
    spotOcean:
      default:
        accountId: ${SPOT_ACCOUNT_ID}
        token: ${SPOT_API_TOKEN}
        schedule:
          frequency: { minutes: 15 }
          timeout: { minutes: 10 }
        enableCostAttribution: true
        enableOptimization: true

integrations:
  spotOcean:
    accountId: ${SPOT_ACCOUNT_ID}
    token: ${SPOT_API_TOKEN}
    
# Optional: Configure cost attribution
spotOcean:
  costAttribution:
    teamTagKeys: ['Team', 'team', 'Owner']
    serviceTagKeys: ['Service', 'service', 'Application', 'Component']
  optimization:
    enableAutoOptimization: true
    enableApprovalWorkflow: true
    defaultEnvironment: 'dev'
```

### Add Frontend Components

Update `packages/app/src/components/catalog/EntityPage.tsx`:

```typescript
import {
  SpotOceanOverviewPage,
  ClusterStatusDashboard,
  CostOptimizationDashboard,
} from '@tater/backstage-provider-spot-ocean';

// Add to your entity page routing
const oceanClusterPage = (
  <EntityLayout>
    <EntityLayout.Route path="/" title="Overview">
      <SpotOceanOverviewPage />
    </EntityLayout.Route>
    <EntityLayout.Route path="/status" title="Status">
      <ClusterStatusDashboard clusterId={entity.metadata.annotations?.['spot.io/ocean-cluster-id']} />
    </EntityLayout.Route>
    <EntityLayout.Route path="/costs" title="Costs">
      <CostOptimizationDashboard clusterId={entity.metadata.annotations?.['spot.io/ocean-cluster-id']} />
    </EntityLayout.Route>
  </EntityLayout>
);
```

## Step 4: Set Up Test Cluster

### Option A: Use Existing Spot Ocean Cluster
If you have an existing Ocean cluster, note down:
- Cluster ID (e.g., `o-12345`)
- Account ID
- API Token (from Spot console > Settings > API)

### Option B: Create Test Ocean Cluster
```bash
# Using Spot CLI (if available)
spot ocean cluster create \
  --cluster-name "backstage-test-cluster" \
  --region "us-east-1" \
  --node-instance-types "t3.medium,t3.large"

# Or use the Spot console at https://console.spotinst.com
```

### Option C: Use Mock Data for Development
Enable mock mode in `app-config.yaml`:
```yaml
spotOcean:
  mock: true  # Uses generated test data
  mockClusters:
    - id: 'o-mock-123'
      name: 'test-cluster'
      region: 'us-east-1'
```

## Step 5: Add Test Entities

Create `catalog-info.yaml` files for your clusters:

```yaml
apiVersion: backstage.io/v1alpha1
kind: Resource
metadata:
  name: ocean-cluster-prod
  annotations:
    spot.io/ocean-cluster-id: 'o-12345'
    spot.io/account-id: 'act-12345'
    environment: 'production'
  tags:
    - spot-ocean
    - kubernetes
spec:
  type: ocean-cluster
  owner: platform-team
  system: kubernetes-infrastructure
---
apiVersion: backstage.io/v1alpha1
kind: Resource
metadata:
  name: ocean-cluster-dev
  annotations:
    spot.io/ocean-cluster-id: 'o-67890'
    spot.io/account-id: 'act-12345'
    environment: 'development'
  tags:
    - spot-ocean
    - kubernetes
spec:
  type: ocean-cluster
  owner: platform-team
  system: kubernetes-infrastructure
```

## Step 6: Start Backstage

```bash
# In your Backstage app directory
yarn dev
```

Visit `http://localhost:3000` and navigate to:
- **Catalog** to see your Ocean clusters
- **Resource pages** to see the Spot Ocean dashboards
- **Settings** to configure optimization policies

## Troubleshooting

### Common Issues

1. **API Token Issues**
   - Verify token has read permissions for Ocean API
   - Check account ID matches your Spot account

2. **No Clusters Appearing**
   - Check backend logs for API errors
   - Verify network connectivity to Spot API
   - Ensure cluster IDs are correct

3. **Dashboard Not Loading**
   - Check browser console for React errors
   - Verify all dependencies are installed
   - Check entity annotations are correct

### Enable Debug Logging
```yaml
# app-config.yaml
backend:
  logger:
    level: debug
  winston:
    level: debug
```

### Test API Connection
```bash
# Test Spot API connection
curl -H "Authorization: Bearer YOUR_TOKEN" \
  "https://api.spotinst.io/ocean/aws/k8s/cluster?accountId=YOUR_ACCOUNT_ID"
```

## Next Steps

1. **Configure Policies**: Set up optimization policies for different environments
2. **Set up Notifications**: Configure Slack/email alerts for critical events  
3. **Add More Entities**: Import additional clusters and resources
4. **Customize Dashboards**: Modify components to match your needs
5. **Set up CI/CD**: Integrate with your deployment pipelines

## Getting Help

- Check the [Spot API Documentation](https://docs.spot.io/api/)
- Review [Backstage Documentation](https://backstage.io/docs)
- Look at example configurations in `/examples` directory