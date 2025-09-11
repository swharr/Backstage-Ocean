# Spot Ocean Backstage Provider - Developer Quickstart

This guide assumes you have an existing Backstage instance and want to integrate the Spot Ocean provider to add cost attribution, resource optimization, and cluster monitoring capabilities.

## Prerequisites

- Existing Backstage application (v1.20+)
- Node.js 18+ and yarn/npm
- Spot.io account with Ocean clusters
- API access to Spot.io (token and account ID)

## Installation

Add the provider to your existing Backstage application:

```bash
# From your Backstage app root directory
yarn add @backstage/plugin-catalog-backend-module-spot-ocean
```

## Backend Configuration

### 1. Register the Provider Module

Update your backend index file to include the Spot Ocean providers:

```typescript
// packages/backend/src/index.ts
import { createBackend } from '@backstage/backend-defaults';

const backend = createBackend();

// Existing modules
backend.add(import('@backstage/plugin-catalog-backend/alpha'));

// Add Spot Ocean providers
backend.add(import('@backstage/plugin-catalog-backend-module-spot-ocean'));

backend.start();
```

### 2. Configure app-config.yaml

Add Spot Ocean configuration to your application config:

```yaml
# app-config.yaml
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

# Feature configuration
spotOcean:
  costAttribution:
    teamTagKeys: ['Team', 'team', 'Owner', 'owner']
    serviceTagKeys: ['Service', 'service', 'Application', 'application']
    enableRealTimeUpdates: true
  optimization:
    enableAutoOptimization: true
    enableApprovalWorkflow: true
    defaultEnvironment: 'development'
    enableInterception: true
  monitoring:
    enableRealTimeMonitoring: true
    refreshInterval: 30000
    enableNotifications: false
```

### 3. Environment Variables

Create or update your `.env` file:

```bash
# .env
SPOT_API_TOKEN=your-spot-api-token
SPOT_ACCOUNT_ID=act-12345678
```

## Frontend Integration

### 1. Add Entity Page Routes

Update your entity pages to include Spot Ocean dashboards:

```typescript
// packages/app/src/components/catalog/EntityPage.tsx
import {
  SpotOceanOverviewPage,
  ClusterStatusDashboard,
  CostOptimizationDashboard,
  HeadroomVisualization,
  RealTimeStatusMonitor,
} from '@backstage/plugin-catalog-backend-module-spot-ocean';

// Add helper function to detect Ocean clusters
const isSpotOceanCluster = (entity: Entity): boolean => {
  return (
    entity.spec?.type === 'ocean-cluster' ||
    Boolean(entity.metadata.annotations?.['spot.io/ocean-cluster-id'])
  );
};

// Create Ocean cluster entity page
const oceanClusterPage = (
  <EntityLayout>
    <EntityLayout.Route path="/" title="Overview">
      <SpotOceanOverviewPage />
    </EntityLayout.Route>

    <EntityLayout.Route path="/status" title="Status">
      <Grid container spacing={3}>
        <Grid item xs={12}>
          <RealTimeStatusMonitor />
        </Grid>
        <Grid item xs={12}>
          <ClusterStatusDashboard />
        </Grid>
      </Grid>
    </EntityLayout.Route>

    <EntityLayout.Route path="/performance" title="Performance">
      <HeadroomVisualization showPredictions={true} />
    </EntityLayout.Route>

    <EntityLayout.Route path="/optimization" title="Cost Analysis">
      <CostOptimizationDashboard />
    </EntityLayout.Route>

    <EntityLayout.Route path="/docs" title="Docs">
      <EntityTechdocsContent />
    </EntityLayout.Route>
  </EntityLayout>
);

// Update main entity page switch
export const entityPage = (
  <EntitySwitch>
    <EntitySwitch.Case if={isEntityKind('component')} children={componentPage} />
    <EntitySwitch.Case if={isEntityKind('api')} children={apiPage} />
    <EntitySwitch.Case if={isEntityKind('group')} children={groupPage} />
    <EntitySwitch.Case if={isEntityKind('user')} children={userPage} />
    <EntitySwitch.Case if={isEntityKind('system')} children={systemPage} />
    <EntitySwitch.Case if={isEntityKind('domain')} children={domainPage} />
    <EntitySwitch.Case if={isSpotOceanCluster} children={oceanClusterPage} />
    <EntitySwitch.Case children={defaultEntityPage} />
  </EntitySwitch>
);
```

### 2. Optional: Add Navigation Menu Item

Add a dedicated navigation item for Ocean resources:

```typescript
// packages/app/src/components/Root/Root.tsx
import { SpotOceanIcon } from '@backstage/plugin-catalog-backend-module-spot-ocean';

export const Root = ({ children }: PropsWithChildren<{}>) => (
  <SidebarPage>
    <Sidebar>
      {/* Existing items */}
      <SidebarItem icon={HomeIcon} to="catalog" text="Home" />
      <SidebarItem icon={ExtensionIcon} to="api-docs" text="APIs" />
      <SidebarItem icon={LibraryBooks} to="docs" text="Docs" />
      <SidebarItem icon={CreateComponentIcon} to="create" text="Create..." />
      
      {/* Add Ocean resources */}
      <SidebarItem 
        icon={SpotOceanIcon} 
        to="catalog?filters[kind]=resource&filters[spec.type]=ocean-cluster" 
        text="Ocean Clusters" 
      />
      
      <SidebarSpace />
      <SidebarDivider />
      <SidebarItem icon={MapIcon} to="tech-radar" text="Tech Radar" />
    </Sidebar>
    {children}
  </SidebarPage>
);
```

## Create Ocean Cluster Entities

Create catalog entities for your Ocean clusters:

```yaml
# catalog-info.yaml or separate entity files
apiVersion: backstage.io/v1alpha1
kind: Resource
metadata:
  name: ocean-cluster-production
  title: Production Ocean Cluster
  description: Main production Kubernetes cluster managed by Spot Ocean
  annotations:
    spot.io/ocean-cluster-id: 'o-1a2b3c4d'
    spot.io/account-id: 'act-12345678'
    environment: 'production'
    region: 'us-east-1'
  tags:
    - spot-ocean
    - kubernetes
    - production
  links:
    - url: https://console.spotinst.com/ocean/cluster/o-1a2b3c4d
      title: Spot Console
      icon: dashboard
spec:
  type: ocean-cluster
  owner: platform-team
  system: kubernetes-infrastructure
  lifecycle: production
---
apiVersion: backstage.io/v1alpha1
kind: Resource
metadata:
  name: ocean-cluster-staging
  title: Staging Ocean Cluster
  description: Staging environment for testing deployments
  annotations:
    spot.io/ocean-cluster-id: 'o-5e6f7g8h'
    spot.io/account-id: 'act-12345678'
    environment: 'staging'
    region: 'us-west-2'
  tags:
    - spot-ocean
    - kubernetes
    - staging
spec:
  type: ocean-cluster
  owner: platform-team
  system: kubernetes-infrastructure
  lifecycle: experimental
```

## Testing the Integration

### 1. Start Backstage

```bash
yarn dev
```

### 2. Verify Provider Registration

Check the backend logs for successful provider registration:

```
[spot-ocean-provider] Registered Spot Ocean entity provider
[spot-ocean-provider] Discovered 2 Ocean clusters
[catalog] Processing location default:spot-ocean-provider
```

### 3. Browse Ocean Clusters

1. Navigate to your Backstage catalog
2. Filter by Kind: `Resource` and Type: `ocean-cluster`
3. Click on any cluster to access the Ocean dashboard

## API Integration Examples

### Programmatic Access

Use the Spot Ocean client directly in your backend plugins:

```typescript
// Custom backend plugin example
import { SpotOceanClient } from '@backstage/plugin-catalog-backend-module-spot-ocean';
import { Config } from '@backstage/config';

export class MyBackendService {
  private spotClient: SpotOceanClient;

  constructor(config: Config, logger: Logger) {
    this.spotClient = new SpotOceanClient({
      token: config.getString('spotOcean.token'),
      accountId: config.getString('spotOcean.accountId'),
      logger,
    });
  }

  async getClusterCosts(clusterId: string): Promise<CostAttribution[]> {
    return this.spotClient.getCostAttribution({ clusterId });
  }

  async optimizeCluster(clusterId: string, environment: string) {
    const optimizer = new ResourceOptimizer(this.spotClient, this.logger);
    return optimizer.optimizeOceanCluster(cluster, { environment });
  }
}
```

### Frontend Hook Usage

Access Ocean data in your React components:

```typescript
// Custom frontend component
import { useEntity } from '@backstage/plugin-catalog-react';
import { useSpotOceanClient } from '@backstage/plugin-catalog-backend-module-spot-ocean';

export const MyCustomComponent: React.FC = () => {
  const { entity } = useEntity();
  const spotClient = useSpotOceanClient();
  const [clusterMetrics, setClusterMetrics] = useState<ClusterMetrics | null>(null);

  const clusterId = entity.metadata.annotations?.['spot.io/ocean-cluster-id'];

  useEffect(() => {
    if (clusterId) {
      spotClient.getClusterMetrics(clusterId)
        .then(setClusterMetrics)
        .catch(console.error);
    }
  }, [clusterId, spotClient]);

  if (!clusterMetrics) return <CircularProgress />;

  return (
    <Card>
      <CardContent>
        <Typography variant="h6">Cluster Utilization</Typography>
        <LinearProgress 
          variant="determinate" 
          value={clusterMetrics.cpuUtilization * 100} 
        />
        <Typography variant="body2">
          CPU: {(clusterMetrics.cpuUtilization * 100).toFixed(1)}%
        </Typography>
      </CardContent>
    </Card>
  );
};
```

## Configuration Options

### Cost Attribution

Configure how costs are attributed to teams and services:

```yaml
spotOcean:
  costAttribution:
    # Tag keys to identify team ownership
    teamTagKeys: ['Team', 'team', 'Owner', 'owner', 'squad']
    
    # Tag keys to identify service/application
    serviceTagKeys: ['Service', 'service', 'Application', 'app', 'Component']
    
    # Update frequency for cost data
    refreshInterval: 3600000  # 1 hour in ms
    
    # Enable real-time cost updates
    enableRealTimeUpdates: true
    
    # Cost calculation window
    defaultTimeRange: 30  # days
```

### Resource Optimization

Configure optimization policies:

```yaml
spotOcean:
  optimization:
    # Enable automatic optimization suggestions
    enableAutoOptimization: true
    
    # Require approval for production changes
    enableApprovalWorkflow: true
    
    # Default environment for new clusters
    defaultEnvironment: 'development'
    
    # Enable request interception for cost savings
    enableInterception: true
    
    # Custom optimization policies
    policies:
      - environment: 'development'
        resourceLimits:
          maxCpuCores: 4
          maxMemoryGb: 8
          maxInstanceCount: 3
          allowedInstanceTypes: ['t3.micro', 't3.small', 't3.medium']
          spotPercentageMin: 90
        autoApply: true
        requiresApproval: false
      
      - environment: 'production'
        resourceLimits:
          maxCpuCores: 1000  # No limit
          maxMemoryGb: 1000  # No limit
          maxInstanceCount: 100
          allowedInstanceTypes: ['*']
          spotPercentageMin: 70
        autoApply: false
        requiresApproval: true
```

### Monitoring and Alerts

Configure real-time monitoring:

```yaml
spotOcean:
  monitoring:
    # Enable real-time status monitoring
    enableRealTimeMonitoring: true
    
    # Refresh interval for metrics (milliseconds)
    refreshInterval: 30000  # 30 seconds
    
    # Enable browser notifications
    enableNotifications: true
    
    # Alert thresholds
    notificationThresholds:
      cpu: 80        # CPU utilization %
      memory: 85     # Memory utilization %
      storage: 90    # Storage utilization %
      cost: 1000     # Daily cost in USD
    
    # Notification channels
    notifications:
      email:
        enabled: false
        recipients: ['devops@company.com']
      slack:
        enabled: false
        webhook: 'https://hooks.slack.com/...'
        channel: '#alerts'
      webhook:
        enabled: false
        url: 'https://your-webhook-endpoint.com/alerts'
```

## Troubleshooting

### Provider Not Loading

Check backend logs for authentication errors:

```bash
# Look for these log entries
grep "spot-ocean" packages/backend/dist/bundle.js.log

# Common issues:
# - Invalid API token
# - Incorrect account ID  
# - Network connectivity issues
```

### Entities Not Appearing

Verify entity processing:

```bash
# Check catalog processing logs
curl http://localhost:7007/api/catalog/locations

# Manually trigger refresh
curl -X POST http://localhost:7007/api/catalog/locations/spot-ocean/refresh
```

### Dashboard Components Not Loading

Check frontend console for React errors:

```javascript
// Common issues in browser console:
// - Missing peer dependencies
// - Component import errors
// - Material-UI version conflicts
```

### API Rate Limiting

Configure request throttling:

```yaml
spotOcean:
  rateLimit:
    requestsPerSecond: 10
    burstCapacity: 50
```

## Next Steps

- **Configure Optimization Policies**: Customize resource limits for your environments
- **Set Up Notifications**: Configure alerts for your team communication channels
- **Integrate with CI/CD**: Use optimization APIs in deployment pipelines
- **Custom Dashboards**: Build additional views using the provided React components
- **Cost Reporting**: Set up scheduled cost attribution reports

For advanced configuration and customization, refer to the [Advanced Configuration Guide](ADVANCED.md).