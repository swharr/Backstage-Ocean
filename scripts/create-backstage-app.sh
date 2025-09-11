#!/bin/bash

# Script to create a Backstage app with Spot Ocean provider pre-configured

set -e

APP_NAME=${1:-"backstage-spot-ocean-demo"}
CURRENT_DIR=$(pwd)

echo "🚀 Creating Backstage app with Spot Ocean provider..."
echo "App name: $APP_NAME"

# Create Backstage app
echo "📦 Creating Backstage app..."
npx @backstage/create-app@latest "$APP_NAME" --skip-install

cd "$APP_NAME"

# Install dependencies and our provider
echo "📥 Installing dependencies..."
yarn install

echo "🔧 Adding Spot Ocean provider..."
yarn add "file:$CURRENT_DIR"

# Configure backend
echo "⚙️ Configuring backend..."
cat > packages/backend/src/index.ts << 'EOF'
import { createBackend } from '@backstage/backend-defaults';

const backend = createBackend();

// Add standard plugins
backend.add(import('@backstage/plugin-app-backend'));
backend.add(import('@backstage/plugin-auth-backend'));
backend.add(import('@backstage/plugin-catalog-backend/alpha'));
backend.add(import('@backstage/plugin-kubernetes-backend/alpha'));
backend.add(import('@backstage/plugin-scaffolder-backend/alpha'));
backend.add(import('@backstage/plugin-search-backend/alpha'));
backend.add(import('@backstage/plugin-techdocs-backend/alpha'));

// Add Spot Ocean providers
backend.add(import('@tater/backstage-provider-spot-ocean'));

backend.start();
EOF

# Configure app-config
echo "📝 Configuring app-config..."
cat >> app-config.yaml << 'EOF'

# Spot Ocean Configuration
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
        # Enable mock mode for testing without real clusters
        mock: true

integrations:
  spotOcean:
    accountId: ${SPOT_ACCOUNT_ID}
    token: ${SPOT_API_TOKEN}

# Spot Ocean feature configuration
spotOcean:
  costAttribution:
    teamTagKeys: ['Team', 'team', 'Owner', 'owner']
    serviceTagKeys: ['Service', 'service', 'Application', 'application', 'Component', 'component']
    enableRealTimeUpdates: true
  optimization:
    enableAutoOptimization: true
    enableApprovalWorkflow: true
    defaultEnvironment: 'dev'
    enableInterception: true
  monitoring:
    enableRealTimeMonitoring: true
    refreshInterval: 30000
    enableNotifications: true
    notificationThresholds:
      cpu: 80
      memory: 85
      storage: 90
      cost: 1000
EOF

# Create environment file
echo "🔐 Creating environment file..."
cat > .env << 'EOF'
# Spot.io API Configuration
# Get these from https://console.spotinst.com/settings/tokens
SPOT_API_TOKEN=your-spot-api-token-here
SPOT_ACCOUNT_ID=your-spot-account-id

# Optional: Enable specific features
SPOT_ENABLE_COST_ATTRIBUTION=true
SPOT_ENABLE_OPTIMIZATION=true
SPOT_ENABLE_MONITORING=true
SPOT_ENABLE_MOCK_DATA=true
EOF

# Add frontend components
echo "🎨 Configuring frontend..."
cat > packages/app/src/components/catalog/EntityPage.tsx << 'EOF'
import React from 'react';
import { Button } from '@material-ui/core';
import {
  EntityApiDefinitionCard,
  EntityConsumedApisCard,
  EntityConsumingComponentsCard,
  EntityHasApisCard,
  EntityHasComponentsCard,
  EntityHasResourcesCard,
  EntityHasSubcomponentsCard,
  EntityHasSystemsCard,
  EntityLayout,
  EntityLinksCard,
  EntitySwitch,
  EntityOrphanWarning,
  EntityProcessingErrorsPanel,
  EntityProvidedApisCard,
  EntityProvidingComponentsCard,
  hasCatalogProcessingErrors,
  isEntityKind,
  isOrphan,
} from '@backstage/plugin-catalog-react';
import {
  Direction,
  EntityCatalogGraphCard,
} from '@backstage/plugin-catalog-graph';
import {
  EntityUserProfileCard,
  EntityGroupProfileCard,
  EntityMembersListCard,
  EntityOwnershipCard,
} from '@backstage/plugin-org';
import { EntityTechdocsContent } from '@backstage/plugin-techdocs';
import { EmptyState } from '@backstage/core-components';

import {
  SpotOceanOverviewPage,
  ClusterStatusDashboard,
  CostOptimizationDashboard,
  HeadroomVisualization,
  RealTimeStatusMonitor,
} from '@tater/backstage-provider-spot-ocean';

const entityWarningContent = (
  <>
    <EntitySwitch>
      <EntitySwitch.Case if={isOrphan}>
        <EntityOrphanWarning />
      </EntitySwitch.Case>
    </EntitySwitch>

    <EntitySwitch>
      <EntitySwitch.Case if={hasCatalogProcessingErrors}>
        <EntityProcessingErrorsPanel />
      </EntitySwitch.Case>
    </EntitySwitch>
  </>
);

const overviewContent = (
  <Grid container spacing={3} alignItems="stretch">
    {entityWarningContent}
    <Grid item md={6}>
      <EntityAboutCard variant="gridItem" />
    </Grid>
    <Grid item md={6} xs={12}>
      <EntityCatalogGraphCard variant="gridItem" height={400} />
    </Grid>
    <Grid item md={4} xs={12}>
      <EntityLinksCard />
    </Grid>
    <Grid item md={8} xs={12}>
      <EntityHasSubcomponentsCard variant="gridItem" />
    </Grid>
  </Grid>
);

const serviceEntityPage = (
  <EntityLayout>
    <EntityLayout.Route path="/" title="Overview">
      {overviewContent}
    </EntityLayout.Route>

    <EntityLayout.Route path="/ci-cd" title="CI/CD">
      {cicdContent}
    </EntityLayout.Route>

    <EntityLayout.Route path="/api" title="API">
      <Grid container spacing={3}>
        <Grid item md={6}>
          <EntityProvidedApisCard />
        </Grid>
        <Grid item md={6}>
          <EntityConsumedApisCard />
        </Grid>
      </Grid>
    </EntityLayout.Route>

    <EntityLayout.Route path="/dependencies" title="Dependencies">
      <Grid container spacing={3}>
        <Grid item md={6}>
          <EntityDependsOnComponentsCard variant="gridItem" />
        </Grid>
        <Grid item md={6}>
          <EntityDependsOnResourcesCard variant="gridItem" />
        </Grid>
      </Grid>
    </EntityLayout.Route>

    <EntityLayout.Route path="/docs" title="Docs">
      <EntityTechdocsContent />
    </EntityLayout.Route>
  </EntityLayout>
);

const websiteEntityPage = (
  <EntityLayout>
    <EntityLayout.Route path="/" title="Overview">
      {overviewContent}
    </EntityLayout.Route>

    <EntityLayout.Route path="/ci-cd" title="CI/CD">
      {cicdContent}
    </EntityLayout.Route>

    <EntityLayout.Route path="/dependencies" title="Dependencies">
      <Grid container spacing={3}>
        <Grid item md={6}>
          <EntityDependsOnComponentsCard variant="gridItem" />
        </Grid>
        <Grid item md={6}>
          <EntityDependsOnResourcesCard variant="gridItem" />
        </Grid>
      </Grid>
    </EntityLayout.Route>

    <EntityLayout.Route path="/docs" title="Docs">
      <EntityTechdocsContent />
    </EntityLayout.Route>
  </EntityLayout>
);

/**
 * NOTE: This page is designed to work on small screens such as mobile devices.
 * This is based on Material UI Grid. If breakpoints are used, each grid item must set the `xs` prop to a column size or to `true`,
 * since this does not default. If no breakpoints are used, the items will equitably share the available space.
 * https://material-ui.com/components/grid/#basic-grid.
 */

const defaultEntityPage = (
  <EntityLayout>
    <EntityLayout.Route path="/" title="Overview">
      {overviewContent}
    </EntityLayout.Route>

    <EntityLayout.Route path="/docs" title="Docs">
      <EntityTechdocsContent />
    </EntityLayout.Route>
  </EntityLayout>
);

const componentPage = (
  <EntitySwitch>
    <EntitySwitch.Case if={isEntityKind('component')} children={componentEntityPage} />
    <EntitySwitch.Case if={isEntityKind('api')} children={apiEntityPage} />
    <EntitySwitch.Case children={defaultEntityPage} />
  </EntitySwitch>
);

const apiPage = (
  <EntityLayout>
    <EntityLayout.Route path="/" title="Overview">
      <Grid container spacing={3}>
        {entityWarningContent}
        <Grid item md={6}>
          <EntityAboutCard />
        </Grid>
        <Grid item md={6} xs={12}>
          <EntityCatalogGraphCard variant="gridItem" height={400} />
        </Grid>
        <Grid item md={4} xs={12}>
          <EntityLinksCard />
        </Grid>
        <Grid item md={8} xs={12}>
          <EntityProvidingComponentsCard />
        </Grid>
      </Grid>
    </EntityLayout.Route>

    <EntityLayout.Route path="/definition" title="Definition">
      <Grid container spacing={3}>
        <Grid item xs={12}>
          <EntityApiDefinitionCard />
        </Grid>
      </Grid>
    </EntityLayout.Route>
  </EntityLayout>
);

const userPage = (
  <EntityLayout>
    <EntityLayout.Route path="/" title="Overview">
      <Grid container spacing={3}>
        {entityWarningContent}
        <Grid item xs={12} md={6}>
          <EntityUserProfileCard variant="gridItem" />
        </Grid>
        <Grid item xs={12} md={6}>
          <EntityOwnershipCard variant="gridItem" />
        </Grid>
      </Grid>
    </EntityLayout.Route>
  </EntityLayout>
);

const groupPage = (
  <EntityLayout>
    <EntityLayout.Route path="/" title="Overview">
      <Grid container spacing={3}>
        {entityWarningContent}
        <Grid item xs={12} md={6}>
          <EntityGroupProfileCard variant="gridItem" />
        </Grid>
        <Grid item xs={12} md={6}>
          <EntityOwnershipCard variant="gridItem" />
        </Grid>
        <Grid item xs={12}>
          <EntityMembersListCard />
        </Grid>
      </Grid>
    </EntityLayout.Route>
  </EntityLayout>
);

const systemPage = (
  <EntityLayout>
    <EntityLayout.Route path="/" title="Overview">
      <Grid container spacing={3}>
        {entityWarningContent}
        <Grid item md={6} xs={12}>
          <EntityAboutCard variant="gridItem" />
        </Grid>
        <Grid item md={6} xs={12}>
          <EntityCatalogGraphCard variant="gridItem" height={400} />
        </Grid>
        <Grid item md={6} xs={12}>
          <EntityHasComponentsCard variant="gridItem" />
        </Grid>
        <Grid item md={6} xs={12}>
          <EntityHasApisCard variant="gridItem" />
        </Grid>
        <Grid item md={6} xs={12}>
          <EntityHasResourcesCard variant="gridItem" />
        </Grid>
      </Grid>
    </EntityLayout.Route>
    <EntityLayout.Route path="/diagram" title="Diagram">
      <EntityCatalogGraphCard
        variant="gridItem"
        direction={Direction.TOP_BOTTOM}
        title="System Diagram"
        height={700}
        relations={[
          RELATION_PART_OF,
          RELATION_HAS_PART,
          RELATION_API_CONSUMED_BY,
          RELATION_API_PROVIDED_BY,
          RELATION_CONSUMES_API,
          RELATION_PROVIDES_API,
          RELATION_DEPENDENCY_OF,
          RELATION_DEPENDS_ON,
        ]}
        unidirectional={false}
      />
    </EntityLayout.Route>
  </EntityLayout>
);

const domainPage = (
  <EntityLayout>
    <EntityLayout.Route path="/" title="Overview">
      <Grid container spacing={3}>
        {entityWarningContent}
        <Grid item md={6} xs={12}>
          <EntityAboutCard variant="gridItem" />
        </Grid>
        <Grid item md={6} xs={12}>
          <EntityCatalogGraphCard variant="gridItem" height={400} />
        </Grid>
        <Grid item md={6} xs={12}>
          <EntityHasSystemsCard variant="gridItem" />
        </Grid>
      </Grid>
    </EntityLayout.Route>
  </EntityLayout>
);

// Spot Ocean Resource Page
const spotOceanResourcePage = (
  <EntityLayout>
    <EntityLayout.Route path="/" title="Overview">
      <SpotOceanOverviewPage />
    </EntityLayout.Route>

    <EntityLayout.Route path="/status" title="Status">
      <RealTimeStatusMonitor />
    </EntityLayout.Route>

    <EntityLayout.Route path="/performance" title="Performance">
      <HeadroomVisualization />
    </EntityLayout.Route>

    <EntityLayout.Route path="/costs" title="Cost Analysis">
      <CostOptimizationDashboard />
    </EntityLayout.Route>

    <EntityLayout.Route path="/docs" title="Docs">
      <EntityTechdocsContent />
    </EntityLayout.Route>
  </EntityLayout>
);

// Check if entity is a Spot Ocean cluster
const isSpotOceanCluster = (entity: Entity) => {
  return entity.spec?.type === 'ocean-cluster' || 
         entity.metadata.annotations?.['spot.io/ocean-cluster-id'];
};

export const entityPage = (
  <EntitySwitch>
    <EntitySwitch.Case if={isEntityKind('component')} children={componentPage} />
    <EntitySwitch.Case if={isEntityKind('api')} children={apiPage} />
    <EntitySwitch.Case if={isEntityKind('group')} children={groupPage} />
    <EntitySwitch.Case if={isEntityKind('user')} children={userPage} />
    <EntitySwitch.Case if={isEntityKind('system')} children={systemPage} />
    <EntitySwitch.Case if={isEntityKind('domain')} children={domainPage} />
    <EntitySwitch.Case if={isSpotOceanCluster} children={spotOceanResourcePage} />
    <EntitySwitch.Case children={defaultEntityPage} />
  </EntitySwitch>
);
EOF

# Create example catalog entities
echo "📄 Creating example entities..."
mkdir -p catalog-entities

cat > catalog-entities/ocean-clusters.yaml << 'EOF'
apiVersion: backstage.io/v1alpha1
kind: Resource
metadata:
  name: ocean-cluster-production
  title: Production Ocean Cluster
  description: Main production Kubernetes cluster managed by Spot Ocean
  annotations:
    spot.io/ocean-cluster-id: 'o-prod-123'
    spot.io/account-id: 'act-123'
    environment: 'production'
    backstage.io/managed-by-location: file:catalog-entities/ocean-clusters.yaml
  tags:
    - spot-ocean
    - kubernetes
    - production
    - infrastructure
  links:
    - url: https://console.spotinst.com/ocean/cluster/o-prod-123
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
  description: Staging environment cluster for testing deployments
  annotations:
    spot.io/ocean-cluster-id: 'o-staging-456'
    spot.io/account-id: 'act-123'
    environment: 'staging'
    backstage.io/managed-by-location: file:catalog-entities/ocean-clusters.yaml
  tags:
    - spot-ocean
    - kubernetes
    - staging
    - infrastructure
  links:
    - url: https://console.spotinst.com/ocean/cluster/o-staging-456
      title: Spot Console
      icon: dashboard
spec:
  type: ocean-cluster
  owner: platform-team
  system: kubernetes-infrastructure
  lifecycle: experimental
---
apiVersion: backstage.io/v1alpha1
kind: Resource
metadata:
  name: ocean-cluster-development
  title: Development Ocean Cluster
  description: Development cluster for feature branches and testing
  annotations:
    spot.io/ocean-cluster-id: 'o-dev-789'
    spot.io/account-id: 'act-123'
    environment: 'development'
    backstage.io/managed-by-location: file:catalog-entities/ocean-clusters.yaml
  tags:
    - spot-ocean
    - kubernetes
    - development
    - infrastructure
  links:
    - url: https://console.spotinst.com/ocean/cluster/o-dev-789
      title: Spot Console
      icon: dashboard
spec:
  type: ocean-cluster
  owner: platform-team
  system: kubernetes-infrastructure
  lifecycle: experimental
EOF

# Add entities to catalog config
cat >> app-config.yaml << 'EOF'

# Add local entities
catalog:
  locations:
    - type: file
      target: catalog-entities/ocean-clusters.yaml
      rules:
        - allow: [Resource]
EOF

echo "✨ Backstage app created successfully!"
echo ""
echo "Next steps:"
echo "1. cd $APP_NAME"
echo "2. Edit .env file with your Spot.io credentials"
echo "3. yarn dev"
echo "4. Open http://localhost:3000"
echo ""
echo "📚 Check docs/SETUP.md for detailed configuration options"
echo "🔍 Browse to Catalog to see your Ocean clusters"
echo ""
echo "🎯 To test with real data:"
echo "   - Set SPOT_API_TOKEN and SPOT_ACCOUNT_ID in .env"
echo "   - Set mock: false in app-config.yaml"
echo "   - Update cluster IDs in catalog-entities/ocean-clusters.yaml"