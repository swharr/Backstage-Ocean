# Cost Attribution Module

The Cost Attribution module extends the Backstage Spot Ocean provider to help developers understand cost information by Team and Service.

## Overview

This module provides:
- **Cost Attribution Data**: Detailed cost breakdown for each Spot Ocean resource
- **Team Cost Summaries**: Aggregated costs by team ownership
- **Service Cost Summaries**: Aggregated costs by service/application
- **React Components**: UI components for visualizing cost data
- **Automated Entity Creation**: Cost entities are automatically created in the Backstage catalog

## Configuration

### Backend Setup

Add the cost provider to your Backstage backend:

```typescript
// packages/backend/src/index.ts
import { catalogModuleSpotOceanCostProvider } from '@backstage/plugin-catalog-backend-module-spot-ocean';

const backend = createBackend();
// ... other modules
backend.add(catalogModuleSpotOceanCostProvider);
```

### Configuration Options

Add to your `app-config.yaml`:

```yaml
catalog:
  providers:
    spotOceanCost:
      - id: production
        baseUrl: https://api.spotinst.io
        accountId: ${SPOT_ACCOUNT_ID}
        token: ${SPOT_API_TOKEN}
        costPeriodDays: 30  # Optional: number of days to look back for cost data (default: 30)
        schedule:
          frequency:
            minutes: 60  # Refresh cost data every hour
          timeout:
            minutes: 10
          initialDelay:
            seconds: 30
```

## Entity Types Created

### Cost Attribution Entities
- **Kind**: `Resource`
- **Type**: `spot-cost-attribution`
- **Description**: Individual cost records for each resource
- **Metadata**: Includes cost breakdown, usage metrics, team, service info

### Team Cost Summary Entities
- **Kind**: `Resource`
- **Type**: `spot-team-cost-summary`
- **Description**: Aggregated costs by team
- **Metadata**: Total cost, resource count, cost breakdown by category

### Service Cost Summary Entities
- **Kind**: `Resource`
- **Type**: `spot-service-cost-summary`
- **Description**: Aggregated costs by service
- **Metadata**: Total cost, associated teams, resource breakdown

## Tag-based Attribution

The module extracts team and service information from resource tags:

### Team Tags (in order of precedence):
- `Team`
- `team`
- `Owner`
- `owner`
- `cost-center`

### Service Tags (in order of precedence):
- `Service`
- `service`
- `Application`
- `application`
- `Component`
- `component`

### Environment Tags:
- `Environment`
- `environment`
- `Env`
- `env`
- `Stage`
- `stage`

## API Client Usage

```typescript
import { SpotOceanClient } from '@backstage/plugin-catalog-backend-module-spot-ocean';

const client = new SpotOceanClient(config, logger);

// Get cost attribution for last 30 days
const costs = await client.getCostAttribution({
  startDate: '2023-01-01',
  endDate: '2023-01-31',
  resourceTypes: ['ocean-cluster'], // Optional filter
  groupBy: 'team' // Optional: 'resource', 'team', 'service'
});

// Get team cost summaries
const teamCosts = await client.getTeamCostSummary({
  startDate: '2023-01-01',
  endDate: '2023-01-31',
  teams: ['backend', 'frontend'] // Optional filter
});

// Get service cost summaries
const serviceCosts = await client.getServiceCostSummary({
  startDate: '2023-01-01',
  endDate: '2023-01-31',
  services: ['api', 'worker'] // Optional filter
});
```

## React Components

### CostSummaryCard

Display cost summary information for teams or services:

```tsx
import { CostSummaryCard } from '@backstage/plugin-catalog-backend-module-spot-ocean';

<CostSummaryCard 
  data={teamCostSummary} 
  type="team" 
/>
```

### CostAttributionTable

Display detailed cost attribution data with sorting and filtering:

```tsx
import { CostAttributionTable } from '@backstage/plugin-catalog-backend-module-spot-ocean';

<CostAttributionTable 
  data={costAttributionData}
  title="Resource Costs"
/>
```

## Data Flow

1. **Collection**: Cost data is fetched from the Spot API on a scheduled basis
2. **Processing**: Raw cost data is transformed and enriched with team/service metadata
3. **Aggregation**: Individual costs are aggregated by team and service
4. **Entity Creation**: Cost entities are created in the Backstage catalog
5. **Visualization**: UI components can display the cost data to users

## Cost Metrics Included

- **Total Cost**: Overall spend for the period
- **Cost Breakdown**: Separate tracking of compute, storage, and network costs
- **Spot Savings**: Amount saved by using Spot instances
- **Spot Savings Percentage**: Percentage savings from Spot usage
- **Usage Metrics**: CPU hours, memory GB-hours, instance hours
- **Period Information**: Start and end dates for the cost data

## Best Practices

### Tagging Strategy
- Ensure consistent tagging across all resources
- Use standardized team names and service identifiers
- Include environment tags for proper categorization

### Cost Monitoring
- Set up regular cost review cycles
- Monitor cost trends over time
- Use cost attribution data for capacity planning

### Performance
- Cost data is cached and refreshed on schedule
- Consider adjusting refresh frequency based on your needs
- Use resource and team filters to reduce data volume when needed

## Troubleshooting

### Common Issues

1. **Missing Cost Data**: Verify API credentials and permissions
2. **Incorrect Attribution**: Check resource tagging consistency
3. **Performance Issues**: Adjust refresh frequency or add filters

### Debug Logging

Enable debug logging to troubleshoot issues:

```yaml
# app-config.yaml
backend:
  database:
    plugin: cost-attribution
    connection:
      logQueries: true
```

## Migration

When upgrading from previous versions:

1. Update the package to the latest version
2. Add the new cost provider configuration
3. Restart your Backstage backend
4. Cost entities will be created on the next refresh cycle