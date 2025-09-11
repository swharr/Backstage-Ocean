# Backstage Spot Ocean Provider

A comprehensive Backstage provider that integrates Spot Ocean cluster management with cost attribution, resource optimization, and real-time monitoring capabilities.

## Features

- **Cost Attribution**: Track infrastructure costs by team, service, and project with real-time attribution
- **Resource Optimization**: Automatically right-size resources based on environment-specific policies  
- **Real-time Monitoring**: Live cluster status, performance metrics, and health scoring
- **Headroom Analysis**: Capacity planning with predictive scaling recommendations
- **Approval Workflows**: Policy-driven governance with automated and manual approval processes
- **Notification System**: Multi-channel alerts for cost, performance, and optimization events

## Architecture

The provider consists of several integrated modules:

- **Entity Provider**: Discovers and manages Ocean cluster entities in the Backstage catalog
- **Cost Provider**: Aggregates and attributes infrastructure costs across teams and services  
- **Resource Optimizer**: Implements environment-specific optimization policies and request interception
- **Cluster Monitor**: Collects real-time metrics and generates optimization recommendations
- **Recommendation Manager**: Handles approval workflows and change execution
- **Notification Service**: Delivers alerts via browser, email, Slack, and webhooks

## Quick Start

### For Existing Backstage Applications

See the [Developer Quickstart Guide](docs/QUICKSTART.md) for integrating with your existing Backstage instance.

### For New Installations

See the [Complete Bootstrap Guide](docs/BOOTSTRAP-GUIDE.md) for setting up a complete IDP from scratch.

## Installation

```bash
yarn add @backstage/plugin-catalog-backend-module-spot-ocean
```

## Basic Configuration

```yaml
# app-config.yaml
catalog:
  providers:
    spotOcean:
      default:
        accountId: ${SPOT_ACCOUNT_ID}
        token: ${SPOT_API_TOKEN}
        enableCostAttribution: true
        enableOptimization: true

spotOcean:
  costAttribution:
    teamTagKeys: ['Team', 'team', 'Owner']
    serviceTagKeys: ['Service', 'service', 'Application']
  optimization:
    enableAutoOptimization: true
    defaultEnvironment: 'development'
```

## Entity Definition

Define Ocean clusters in your catalog:

```yaml
apiVersion: backstage.io/v1alpha1
kind: Resource
metadata:
  name: ocean-cluster-production
  annotations:
    spot.io/ocean-cluster-id: 'o-1a2b3c4d'
    spot.io/account-id: 'act-12345678'
    environment: 'production'
spec:
  type: ocean-cluster
  owner: platform-team
  system: kubernetes-infrastructure
```

## Dashboard Components

The provider includes comprehensive React components for cluster management:

- **SpotOceanOverviewPage**: Complete cluster dashboard with tabbed interface
- **ClusterStatusDashboard**: Performance metrics and recommendation management
- **CostOptimizationDashboard**: Cost analysis with team/service attribution  
- **HeadroomVisualization**: Capacity planning and workload distribution
- **RealTimeStatusMonitor**: Live monitoring with configurable alerts

## Cost Attribution

Automatically attribute infrastructure costs using resource tags:

```typescript
import { useSpotOceanCosts } from '@backstage/plugin-catalog-backend-module-spot-ocean';

const { teamCosts, serviceCosts } = useSpotOceanCosts({
  timeRange: 30, // days
  clusterId: 'o-1a2b3c4d'
});
```

## Resource Optimization

Configure environment-specific optimization policies:

```yaml
spotOcean:
  optimization:
    policies:
      - environment: 'development'
        resourceLimits:
          maxCpuCores: 4
          maxMemoryGb: 8
          maxInstanceCount: 3
          allowedInstanceTypes: ['t3.micro', 't3.small']
          spotPercentageMin: 90
        autoApply: true
        requiresApproval: false
```

## Monitoring and Alerts

Enable real-time monitoring with multi-channel notifications:

```yaml
spotOcean:
  monitoring:
    enableRealTimeMonitoring: true
    notificationThresholds:
      cpu: 80
      memory: 85
      cost: 1000
    notifications:
      slack:
        enabled: true
        webhook: ${SLACK_WEBHOOK_URL}
        channel: '#platform-alerts'
```

## API Usage

Programmatic access to optimization and cost data:

```typescript
import { 
  SpotOceanClient,
  ResourceOptimizer,
  ClusterMonitor 
} from '@backstage/plugin-catalog-backend-module-spot-ocean';

// Initialize client
const client = new SpotOceanClient({
  token: process.env.SPOT_API_TOKEN,
  accountId: process.env.SPOT_ACCOUNT_ID,
  logger
});

// Optimize cluster configuration
const optimizer = new ResourceOptimizer(client, logger);
const result = await optimizer.optimizeOceanCluster(cluster, { environment: 'dev' });

// Monitor cluster health
const monitor = new ClusterMonitor(client, logger);
const metrics = await monitor.collectClusterMetrics(clusterId);
const health = await monitor.getClusterHealth(clusterId);
```

## Development

### Local Development

```bash
# Clone repository
git clone https://github.com/your-org/backstage-provider-spot-ocean.git
cd backstage-provider-spot-ocean

# Install dependencies
yarn install

# Build provider
yarn build

# Run tests
yarn test

# Create test Backstage app
yarn create-backstage-app
```

### Testing with Mock Data

Enable mock mode for development without real Spot Ocean clusters:

```yaml
# app-config.local.yaml
spotOcean:
  mock: true
  mockClusters:
    - id: 'o-dev-123'
      name: 'development-cluster'
      region: 'us-east-1'
```

## Contributing

We welcome contributions! Please see our [Contributing Guide](CONTRIBUTING.md) for details.

### Development Workflow

1. Fork the repository
2. Create a feature branch
3. Make your changes with tests
4. Submit a pull request

### Running Tests

```bash
# Unit tests
yarn test

# Integration tests
yarn test:integration

# Lint code
yarn lint
```

## Documentation

- [Developer Quickstart](docs/QUICKSTART.md) - Integrate with existing Backstage
- [Bootstrap Guide](docs/BOOTSTRAP-GUIDE.md) - Complete IDP setup from scratch
- [Setup Guide](docs/SETUP.md) - Detailed configuration options
- [API Reference](docs/API.md) - Complete API documentation
- [Examples](examples/) - Sample configurations and use cases

## Configuration Reference

### Provider Configuration

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `accountId` | string | required | Spot.io account ID |
| `token` | string | required | Spot.io API token |
| `enableCostAttribution` | boolean | `true` | Enable cost attribution features |
| `enableOptimization` | boolean | `true` | Enable resource optimization |
| `enableMonitoring` | boolean | `true` | Enable real-time monitoring |
| `mock` | boolean | `false` | Use mock data for testing |

### Cost Attribution

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `teamTagKeys` | string[] | `['Team', 'team']` | Resource tags that identify team ownership |
| `serviceTagKeys` | string[] | `['Service', 'service']` | Resource tags that identify service/application |
| `defaultTimeRange` | number | `30` | Default time range for cost queries (days) |
| `enableRealTimeUpdates` | boolean | `true` | Enable real-time cost updates |

### Optimization Policies

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `enableAutoOptimization` | boolean | `true` | Enable automatic optimization |
| `enableApprovalWorkflow` | boolean | `true` | Require approvals for changes |
| `defaultEnvironment` | string | `'development'` | Default environment for new resources |
| `enableInterception` | boolean | `false` | Intercept resource creation requests |

## Requirements

- Backstage v1.20+
- Node.js 18+
- Spot.io account with Ocean API access
- React 17+ or 18+

## License

This project is licensed under the Apache License 2.0 - see the [LICENSE](LICENSE) file for details.

## Support

- 📖 [Documentation](docs/)
- 🐛 [Issue Tracker](https://github.com/your-org/backstage-provider-spot-ocean/issues)
- 💬 [Discussions](https://github.com/your-org/backstage-provider-spot-ocean/discussions)
- 📧 [Email Support](mailto:support@company.com)

## Changelog

See [CHANGELOG.md](CHANGELOG.md) for version history and changes.