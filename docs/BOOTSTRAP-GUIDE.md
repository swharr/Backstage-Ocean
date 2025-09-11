# Complete Backstage IDP Setup with Spot Ocean Integration

This comprehensive guide walks through setting up a complete Internal Developer Platform (IDP) using Backstage with integrated Spot Ocean cost attribution, resource optimization, and monitoring capabilities from scratch.

## Overview

By the end of this guide, you will have:

- A production-ready Backstage IDP instance
- Complete Spot Ocean integration with cost visibility
- Automated resource optimization policies
- Real-time cluster monitoring and alerting
- CI/CD integration for infrastructure management
- Team-based cost attribution and governance

## Prerequisites

### Required Accounts and Access

- **Spot.io Account**: With Ocean clusters and API access
- **Cloud Provider**: AWS account with Ocean-managed EKS clusters
- **Git Repository**: For storing Backstage configuration and entities
- **Container Registry**: For hosting custom Backstage images (optional)

### Required Tools

```bash
# Core tools
node --version  # v18+ required
yarn --version  # v1.22+ required
git --version   # v2.30+ required

# Optional but recommended
docker --version
kubectl version --client
```

### Spot.io Setup

1. **Create API Token**:
   ```bash
   # Navigate to Spot Console
   open https://console.spotinst.com/settings/tokens
   
   # Create token with permissions:
   # - Ocean: Read, Write
   # - Elastigroup: Read
   # - General: Read Account
   ```

2. **Note Account Details**:
   ```bash
   # Required values:
   SPOT_ACCOUNT_ID=act-12345678    # From account settings
   SPOT_API_TOKEN=your-token-here  # From step 1
   ```

## Step 1: Create Backstage Application

### Initialize Application

```bash
# Create new Backstage app
npx @backstage/create-app@latest my-company-idp

# Navigate to app directory
cd my-company-idp

# Verify installation
yarn dev
# Should open http://localhost:3000
```

### Directory Structure Overview

```
my-company-idp/
├── packages/
│   ├── app/           # Frontend React application
│   ├── backend/       # Backend Node.js API
│   └── common/        # Shared types and utilities
├── plugins/           # Custom plugins (we'll add Spot Ocean here)
├── catalog-info.yaml  # Backstage service definition
├── app-config.yaml    # Main configuration
└── app-config.local.yaml  # Local overrides
```

## Step 2: Install Spot Ocean Provider

### Add the Provider Package

```bash
# Install the Spot Ocean provider
yarn add @backstage/plugin-catalog-backend-module-spot-ocean

# Install additional dependencies for advanced features
yarn add @backstage/plugin-kubernetes-backend
yarn add @backstage/plugin-techdocs-backend
```

### Configure Backend Integration

Update the backend to include all required modules:

```typescript
// packages/backend/src/index.ts
import { createBackend } from '@backstage/backend-defaults';

const backend = createBackend();

// Core Backstage plugins
backend.add(import('@backstage/plugin-app-backend/alpha'));
backend.add(import('@backstage/plugin-auth-backend'));
backend.add(import('@backstage/plugin-catalog-backend/alpha'));
backend.add(import('@backstage/plugin-kubernetes-backend/alpha'));
backend.add(import('@backstage/plugin-scaffolder-backend/alpha'));
backend.add(import('@backstage/plugin-search-backend/alpha'));
backend.add(import('@backstage/plugin-techdocs-backend/alpha'));

// Spot Ocean integration
backend.add(import('@backstage/plugin-catalog-backend-module-spot-ocean'));

// Optional: Add cost reporting scheduler
backend.add(import('@backstage/plugin-scaffolder-backend-module-rails'));

backend.start();
```

## Step 3: Configure Application Settings

### Main Configuration File

Create comprehensive application configuration:

```yaml
# app-config.yaml
app:
  title: Company IDP
  baseUrl: http://localhost:3000

organization:
  name: My Company

backend:
  baseUrl: http://localhost:7007
  listen:
    port: 7007
  csp:
    connect-src: ["'self'", 'http:', 'https:']
  cors:
    origin: http://localhost:3000
    methods: [GET, HEAD, PATCH, POST, PUT, DELETE]
    credentials: true
  database:
    client: better-sqlite3
    connection: ':memory:'

integrations:
  github:
    - host: github.com
      token: ${GITHUB_TOKEN}
  
  spotOcean:
    accountId: ${SPOT_ACCOUNT_ID}
    token: ${SPOT_API_TOKEN}
    baseUrl: 'https://api.spotinst.io'

techdocs:
  builder: 'local'
  generator:
    runIn: 'local'
  publisher:
    type: 'local'

auth:
  providers:
    github:
      development:
        clientId: ${AUTH_GITHUB_CLIENT_ID}
        clientSecret: ${AUTH_GITHUB_CLIENT_SECRET}

scaffolder:
  defaultAuthor:
    name: Platform Team
    email: platform@company.com
  defaultCommitMessage: 'Initial commit'

catalog:
  import:
    entityFilename: catalog-info.yaml
    pullRequestBranchName: backstage-integration
  rules:
    - allow: [Component, System, API, Resource, Location, User, Group, Domain]
  
  locations:
    # Local entity definitions
    - type: file
      target: ../../catalog-entities/**/*.yaml
      rules:
        - allow: [Component, System, API, Resource, Domain, Location, User, Group]
    
    # GitHub organization scanning (optional)
    - type: github-org
      target: https://github.com/my-org
      rules:
        - allow: [User, Group]
  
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
        enableMonitoring: true

# Spot Ocean feature configuration
spotOcean:
  costAttribution:
    teamTagKeys: ['Team', 'team', 'Owner', 'owner', 'Squad', 'squad']
    serviceTagKeys: ['Service', 'service', 'Application', 'app', 'Component', 'component']
    enableRealTimeUpdates: true
    defaultTimeRange: 30
    costCalculation:
      includeStorage: true
      includeNetworking: true
      includeDataTransfer: true
  
  optimization:
    enableAutoOptimization: true
    enableApprovalWorkflow: true
    defaultEnvironment: 'development'
    enableInterception: true
    
    policies:
      # Development environment - aggressive optimization
      - environment: 'development'
        resourceLimits:
          maxCpuCores: 4
          maxMemoryGb: 8
          maxInstanceCount: 3
          allowedInstanceTypes: ['t3.micro', 't3.small', 't3.medium']
          spotPercentageMin: 95
        autoApply: true
        requiresApproval: false
        
      # Staging environment - moderate optimization
      - environment: 'staging'
        resourceLimits:
          maxCpuCores: 16
          maxMemoryGb: 32
          maxInstanceCount: 10
          allowedInstanceTypes: ['t3.*', 'm5.large', 'm5.xlarge']
          spotPercentageMin: 85
        autoApply: false
        requiresApproval: true
        
      # Production environment - minimal optimization
      - environment: 'production'
        resourceLimits:
          maxCpuCores: 1000
          maxMemoryGb: 1000
          maxInstanceCount: 100
          allowedInstanceTypes: ['*']
          spotPercentageMin: 70
        autoApply: false
        requiresApproval: true
  
  monitoring:
    enableRealTimeMonitoring: true
    refreshInterval: 30000
    enableNotifications: true
    
    notificationThresholds:
      cpu: 80
      memory: 85
      storage: 90
      cost: 1000
    
    notifications:
      email:
        enabled: true
        recipients: ['devops@company.com', 'platform@company.com']
        smtpConfig:
          host: ${SMTP_HOST}
          port: ${SMTP_PORT}
          secure: true
          auth:
            user: ${SMTP_USER}
            pass: ${SMTP_PASS}
      
      slack:
        enabled: true
        webhook: ${SLACK_WEBHOOK_URL}
        channel: '#platform-alerts'
        mentionUsers: ['@devops-oncall']
      
      webhook:
        enabled: true
        url: ${WEBHOOK_ALERT_URL}
        headers:
          Authorization: 'Bearer ${WEBHOOK_TOKEN}'

kubernetes:
  serviceLocatorMethod:
    type: 'multiTenant'
  clusterLocatorMethods:
    - type: 'config'
      clusters:
        - url: ${K8S_CLUSTER_URL}
          name: production
          authProvider: 'aws'
        - url: ${K8S_STAGING_URL}
          name: staging
          authProvider: 'aws'
```

### Environment Configuration

Create environment-specific configuration:

```bash
# .env
# Spot.io Configuration
SPOT_ACCOUNT_ID=act-12345678
SPOT_API_TOKEN=your-spot-api-token

# GitHub Integration
GITHUB_TOKEN=ghp_your-github-token
AUTH_GITHUB_CLIENT_ID=your-oauth-client-id
AUTH_GITHUB_CLIENT_SECRET=your-oauth-client-secret

# Notification Configuration
SMTP_HOST=smtp.company.com
SMTP_PORT=587
SMTP_USER=backstage@company.com
SMTP_PASS=your-smtp-password

SLACK_WEBHOOK_URL=https://hooks.slack.com/services/your/webhook/url
WEBHOOK_ALERT_URL=https://your-webhook-endpoint.com/alerts
WEBHOOK_TOKEN=your-webhook-auth-token

# Kubernetes Clusters
K8S_CLUSTER_URL=https://your-k8s-cluster.region.eks.amazonaws.com
K8S_STAGING_URL=https://your-staging-cluster.region.eks.amazonaws.com
```

### Local Development Overrides

```yaml
# app-config.local.yaml (for local development)
spotOcean:
  # Enable mock data for local development
  mock: true
  mockClusters:
    - id: 'o-dev-123'
      name: 'development-cluster'
      region: 'us-east-1'
    - id: 'o-staging-456'
      name: 'staging-cluster'
      region: 'us-west-2'

backend:
  database:
    client: better-sqlite3
    connection: ':memory:'

catalog:
  providers:
    spotOcean:
      default:
        # Use mock data locally
        mock: true
```

## Step 4: Configure Frontend Components

### Update Entity Pages

Create comprehensive entity page configuration:

```typescript
// packages/app/src/components/catalog/EntityPage.tsx
import React from 'react';
import { Grid } from '@material-ui/core';
import {
  EntityApiDefinitionCard,
  EntityConsumedApisCard,
  EntityConsumingComponentsCard,
  EntityDependsOnComponentsCard,
  EntityDependsOnResourcesCard,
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
  EntityAboutCard,
  hasCatalogProcessingErrors,
  isEntityKind,
  isOrphan,
} from '@backstage/plugin-catalog-react';

import {
  SpotOceanOverviewPage,
  ClusterStatusDashboard,
  CostOptimizationDashboard,
  HeadroomVisualization,
  RealTimeStatusMonitor,
  NotificationProvider,
} from '@backstage/plugin-catalog-backend-module-spot-ocean';

// Helper functions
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

const isSpotOceanCluster = (entity: Entity): boolean => {
  return (
    entity.spec?.type === 'ocean-cluster' ||
    Boolean(entity.metadata.annotations?.['spot.io/ocean-cluster-id'])
  );
};

// Common overview content
const overviewContent = (
  <Grid container spacing={3} alignItems="stretch">
    {entityWarningContent}
    <Grid item md={6}>
      <EntityAboutCard variant="gridItem" />
    </Grid>
    <Grid item md={6} xs={12}>
      <EntityLinksCard />
    </Grid>
    <Grid item md={4} xs={12}>
      <EntityHasSubcomponentsCard variant="gridItem" />
    </Grid>
  </Grid>
);

// Spot Ocean cluster page
const oceanClusterPage = (
  <NotificationProvider>
    <EntityLayout>
      <EntityLayout.Route path="/" title="Overview">
        <SpotOceanOverviewPage />
      </EntityLayout.Route>

      <EntityLayout.Route path="/status" title="Live Status">
        <Grid container spacing={3}>
          <Grid item xs={12}>
            <RealTimeStatusMonitor enableNotifications={true} />
          </Grid>
        </Grid>
      </EntityLayout.Route>

      <EntityLayout.Route path="/performance" title="Performance">
        <Grid container spacing={3}>
          <Grid item xs={12}>
            <ClusterStatusDashboard />
          </Grid>
          <Grid item xs={12}>
            <HeadroomVisualization showPredictions={true} />
          </Grid>
        </Grid>
      </EntityLayout.Route>

      <EntityLayout.Route path="/optimization" title="Cost & Optimization">
        <CostOptimizationDashboard />
      </EntityLayout.Route>

      <EntityLayout.Route path="/docs" title="Documentation">
        <EntityTechdocsContent />
      </EntityLayout.Route>
    </EntityLayout>
  </NotificationProvider>
);

// Component pages (existing)
const componentPage = (
  <EntityLayout>
    <EntityLayout.Route path="/" title="Overview">
      {overviewContent}
    </EntityLayout.Route>
    <EntityLayout.Route path="/ci-cd" title="CI/CD">
      <EntityTechdocsContent />
    </EntityLayout.Route>
  </EntityLayout>
);

// Main entity page router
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

### Update Navigation

Add Ocean clusters to the main navigation:

```typescript
// packages/app/src/components/Root/Root.tsx
import React, { PropsWithChildren } from 'react';
import {
  Sidebar,
  SidebarPage,
  sidebarConfig,
  SidebarContext,
  SidebarItem,
  SidebarDivider,
  SidebarSpace,
} from '@backstage/core-components';
import {
  Settings as SettingsIcon,
  MapIcon,
  LibraryBooks,
  CreateComponentIcon,
  Extension as ExtensionIcon,
  HomeIcon,
} from '@material-ui/icons';
import { MyGroupsSidebarItem } from '@backstage/plugin-org';
import { SearchContextProvider } from '@backstage/plugin-search-react';
import { SidebarSearchModal } from '@backstage/plugin-search';

// Import Spot Ocean icon
import { CloudIcon } from '@material-ui/icons';

export const Root = ({ children }: PropsWithChildren<{}>) => (
  <SidebarPage>
    <Sidebar>
      <SidebarSearchModal />
      <SidebarContext.Provider value={sidebarConfig}>
        <SidebarItem icon={HomeIcon} to="catalog" text="Home" />
        <MyGroupsSidebarItem
          singularTitle="My Squad"
          pluralTitle="My Squads"
          icon={GroupIcon}
        />
        <SidebarItem icon={ExtensionIcon} to="api-docs" text="APIs" />
        <SidebarItem icon={LibraryBooks} to="docs" text="Docs" />
        <SidebarItem icon={CreateComponentIcon} to="create" text="Create..." />
        
        <SidebarDivider />
        
        {/* Infrastructure Section */}
        <SidebarItem 
          icon={CloudIcon} 
          to="catalog?filters[kind]=resource&filters[spec.type]=ocean-cluster" 
          text="Ocean Clusters" 
        />
        <SidebarItem 
          icon={CloudIcon} 
          to="catalog?filters[kind]=resource&filters[metadata.tags]=spot-ocean" 
          text="Spot Resources" 
        />
        
        <SidebarSpace />
        <SidebarDivider />
        
        <SidebarItem icon={MapIcon} to="tech-radar" text="Tech Radar" />
        <SidebarItem icon={SettingsIcon} to="settings" text="Settings" />
      </SidebarContext.Provider>
    </Sidebar>
    <SearchContextProvider>
      {children}
    </SearchContextProvider>
  </SidebarPage>
);
```

## Step 5: Create Catalog Entities

### Organizational Structure

Create a comprehensive entity structure:

```bash
# Create catalog entities directory
mkdir -p catalog-entities/{systems,resources,users,groups}
```

### System Definitions

```yaml
# catalog-entities/systems/kubernetes-infrastructure.yaml
apiVersion: backstage.io/v1alpha1
kind: System
metadata:
  name: kubernetes-infrastructure
  title: Kubernetes Infrastructure
  description: Container orchestration and infrastructure management
  tags:
    - infrastructure
    - kubernetes
    - platform
spec:
  owner: platform-team
  domain: infrastructure
---
apiVersion: backstage.io/v1alpha1
kind: Domain
metadata:
  name: infrastructure
  title: Infrastructure Domain
  description: Core infrastructure and platform services
spec:
  owner: platform-team
```

### Ocean Cluster Resources

```yaml
# catalog-entities/resources/ocean-clusters.yaml
apiVersion: backstage.io/v1alpha1
kind: Resource
metadata:
  name: ocean-prod-us-east-1
  title: Production Ocean Cluster (US East)
  description: Primary production Kubernetes cluster in us-east-1
  annotations:
    spot.io/ocean-cluster-id: 'o-1a2b3c4d'
    spot.io/account-id: 'act-12345678'
    environment: 'production'
    region: 'us-east-1'
    cluster-type: 'primary'
    compliance: 'soc2,pci-dss'
  tags:
    - spot-ocean
    - kubernetes
    - production
    - us-east-1
    - critical
  links:
    - url: https://console.spotinst.com/ocean/cluster/o-1a2b3c4d
      title: Spot Console
      icon: dashboard
    - url: https://k8s-dashboard.company.com/prod-us-east-1
      title: Kubernetes Dashboard
      icon: dashboard
    - url: https://grafana.company.com/d/ocean-prod/ocean-production
      title: Monitoring
      icon: monitoring
spec:
  type: ocean-cluster
  owner: platform-team
  system: kubernetes-infrastructure
  lifecycle: production
---
apiVersion: backstage.io/v1alpha1
kind: Resource
metadata:
  name: ocean-prod-us-west-2
  title: Production Ocean Cluster (US West)
  description: Secondary production cluster for disaster recovery
  annotations:
    spot.io/ocean-cluster-id: 'o-5e6f7g8h'
    spot.io/account-id: 'act-12345678'
    environment: 'production'
    region: 'us-west-2'
    cluster-type: 'secondary'
    compliance: 'soc2,pci-dss'
  tags:
    - spot-ocean
    - kubernetes
    - production
    - us-west-2
    - disaster-recovery
spec:
  type: ocean-cluster
  owner: platform-team
  system: kubernetes-infrastructure
  lifecycle: production
---
apiVersion: backstage.io/v1alpha1
kind: Resource
metadata:
  name: ocean-staging
  title: Staging Ocean Cluster
  description: Pre-production environment for integration testing
  annotations:
    spot.io/ocean-cluster-id: 'o-9i0j1k2l'
    spot.io/account-id: 'act-12345678'
    environment: 'staging'
    region: 'us-east-1'
    cluster-type: 'staging'
  tags:
    - spot-ocean
    - kubernetes
    - staging
    - testing
spec:
  type: ocean-cluster
  owner: platform-team
  system: kubernetes-infrastructure
  lifecycle: experimental
---
apiVersion: backstage.io/v1alpha1
kind: Resource
metadata:
  name: ocean-development
  title: Development Ocean Cluster
  description: Development environment for feature testing
  annotations:
    spot.io/ocean-cluster-id: 'o-3m4n5o6p'
    spot.io/account-id: 'act-12345678'
    environment: 'development'
    region: 'us-east-2'
    cluster-type: 'development'
  tags:
    - spot-ocean
    - kubernetes
    - development
    - experimental
spec:
  type: ocean-cluster
  owner: platform-team
  system: kubernetes-infrastructure
  lifecycle: experimental
```

### Team and User Structure

```yaml
# catalog-entities/groups/teams.yaml
apiVersion: backstage.io/v1alpha1
kind: Group
metadata:
  name: platform-team
  title: Platform Team
  description: Infrastructure and platform engineering team
spec:
  type: team
  profile:
    displayName: Platform Engineering
    email: platform@company.com
  parent: engineering
  children: []
---
apiVersion: backstage.io/v1alpha1
kind: Group
metadata:
  name: engineering
  title: Engineering
  description: All engineering teams
spec:
  type: organization
  profile:
    displayName: Engineering Organization
  children: [platform-team, backend-team, frontend-team]
```

## Step 6: Production Deployment

### Docker Configuration

Create production-ready Docker configuration:

```dockerfile
# Dockerfile
FROM node:18-bullseye-slim

# Install system dependencies
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
    python3 make g++ git ca-certificates && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy package files
COPY package.json yarn.lock ./
COPY packages packages

# Install dependencies
RUN yarn install --frozen-lockfile --network-timeout 600000 && \
    rm -rf "$(yarn cache dir)"

# Copy source code
COPY . .

# Build application
RUN yarn build:backend

# Expose port
EXPOSE 7007

# Set user
USER node

# Start command
CMD ["node", "packages/backend", "--config", "app-config.yaml"]
```

### Kubernetes Deployment

Create Kubernetes deployment manifests:

```yaml
# k8s/namespace.yaml
apiVersion: v1
kind: Namespace
metadata:
  name: backstage
  labels:
    name: backstage
---
# k8s/configmap.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: backstage-config
  namespace: backstage
data:
  app-config.yaml: |
    # Production configuration here
    app:
      title: Company IDP
      baseUrl: https://backstage.company.com
    backend:
      baseUrl: https://backstage.company.com
      database:
        client: pg
        connection:
          host: ${POSTGRES_HOST}
          port: ${POSTGRES_PORT}
          user: ${POSTGRES_USER}
          password: ${POSTGRES_PASSWORD}
          database: ${POSTGRES_DB}
    # ... rest of configuration
---
# k8s/secret.yaml
apiVersion: v1
kind: Secret
metadata:
  name: backstage-secrets
  namespace: backstage
type: Opaque
stringData:
  SPOT_API_TOKEN: "your-spot-token"
  SPOT_ACCOUNT_ID: "act-12345678"
  POSTGRES_PASSWORD: "your-db-password"
  # ... other secrets
---
# k8s/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: backstage
  namespace: backstage
spec:
  replicas: 2
  selector:
    matchLabels:
      app: backstage
  template:
    metadata:
      labels:
        app: backstage
    spec:
      containers:
      - name: backstage
        image: your-registry/backstage:latest
        ports:
        - containerPort: 7007
        envFrom:
        - secretRef:
            name: backstage-secrets
        volumeMounts:
        - name: config
          mountPath: /app/app-config.yaml
          subPath: app-config.yaml
        livenessProbe:
          httpGet:
            path: /healthcheck
            port: 7007
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /healthcheck
            port: 7007
          initialDelaySeconds: 30
          periodSeconds: 10
      volumes:
      - name: config
        configMap:
          name: backstage-config
---
# k8s/service.yaml
apiVersion: v1
kind: Service
metadata:
  name: backstage-service
  namespace: backstage
spec:
  selector:
    app: backstage
  ports:
  - port: 80
    targetPort: 7007
    protocol: TCP
  type: ClusterIP
---
# k8s/ingress.yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: backstage-ingress
  namespace: backstage
  annotations:
    kubernetes.io/ingress.class: nginx
    cert-manager.io/cluster-issuer: letsencrypt-prod
spec:
  tls:
  - hosts:
    - backstage.company.com
    secretName: backstage-tls
  rules:
  - host: backstage.company.com
    http:
      paths:
      - path: /
        pathType: Prefix
        backend:
          service:
            name: backstage-service
            port:
              number: 80
```

### CI/CD Pipeline

Create GitHub Actions workflow for deployment:

```yaml
# .github/workflows/deploy.yml
name: Deploy Backstage

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v3
    
    - name: Setup Node.js
      uses: actions/setup-node@v3
      with:
        node-version: '18'
        cache: 'yarn'
    
    - name: Install dependencies
      run: yarn install --frozen-lockfile
    
    - name: Run tests
      run: yarn test
    
    - name: Run linting
      run: yarn lint
    
    - name: Build application
      run: yarn build

  build-and-deploy:
    needs: test
    runs-on: ubuntu-latest
    if: github.ref == 'refs/heads/main'
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Configure AWS credentials
      uses: aws-actions/configure-aws-credentials@v2
      with:
        aws-access-key-id: ${{ secrets.AWS_ACCESS_KEY_ID }}
        aws-secret-access-key: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
        aws-region: us-east-1
    
    - name: Build and push Docker image
      env:
        ECR_REGISTRY: ${{ steps.login-ecr.outputs.registry }}
        ECR_REPOSITORY: backstage
        IMAGE_TAG: ${{ github.sha }}
      run: |
        docker build -t $ECR_REGISTRY/$ECR_REPOSITORY:$IMAGE_TAG .
        docker push $ECR_REGISTRY/$ECR_REPOSITORY:$IMAGE_TAG
    
    - name: Deploy to EKS
      run: |
        aws eks update-kubeconfig --region us-east-1 --name production-cluster
        kubectl set image deployment/backstage backstage=$ECR_REGISTRY/$ECR_REPOSITORY:$IMAGE_TAG -n backstage
        kubectl rollout status deployment/backstage -n backstage
```

## Step 7: Monitoring and Observability

### Application Monitoring

Configure comprehensive monitoring:

```yaml
# monitoring/prometheus-config.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: prometheus-config
  namespace: monitoring
data:
  prometheus.yml: |
    global:
      scrape_interval: 15s
    
    scrape_configs:
    - job_name: 'backstage'
      static_configs:
      - targets: ['backstage-service.backstage:80']
      metrics_path: /metrics
    
    - job_name: 'spot-ocean-metrics'
      static_configs:
      - targets: ['backstage-service.backstage:80']
      metrics_path: /api/spot-ocean/metrics
```

### Grafana Dashboard

```json
{
  "dashboard": {
    "title": "Backstage Spot Ocean Dashboard",
    "panels": [
      {
        "title": "Cluster Cost Trends",
        "type": "graph",
        "targets": [
          {
            "expr": "spot_ocean_daily_cost",
            "legendFormat": "{{cluster_id}}"
          }
        ]
      },
      {
        "title": "Resource Utilization",
        "type": "singlestat",
        "targets": [
          {
            "expr": "avg(spot_ocean_cpu_utilization)",
            "legendFormat": "CPU %"
          }
        ]
      }
    ]
  }
}
```

## Step 8: Security and Governance

### RBAC Configuration

Configure role-based access control:

```yaml
# catalog-entities/users/rbac.yaml
apiVersion: backstage.io/v1alpha1
kind: User
metadata:
  name: admin
spec:
  memberOf: [platform-team]
  profile:
    email: admin@company.com
    displayName: Platform Admin
---
apiVersion: v1
kind: ConfigMap
metadata:
  name: rbac-policy
data:
  rbac-policy.csv: |
    p, user:admin, catalog-entity, read, allow
    p, user:admin, catalog-entity, write, allow
    p, user:admin, spot-ocean.cluster, optimize, allow
    
    p, group:platform-team, spot-ocean.cluster, read, allow
    p, group:platform-team, spot-ocean.cluster, optimize, allow
    
    p, group:developers, catalog-entity, read, allow
    p, group:developers, spot-ocean.cluster, read, allow
```

### Cost Governance Policies

```yaml
# spotOcean configuration in app-config.yaml
spotOcean:
  governance:
    costLimits:
      daily:
        development: 100    # $100/day limit
        staging: 500        # $500/day limit
        production: 10000   # $10k/day limit
      
    approvalWorkflows:
      costThreshold: 1000   # Require approval for changes > $1k/month impact
      requiredApprovers: 2
      approverGroups: ['platform-team', 'finance-team']
      
    autoShutdown:
      development:
        enabled: true
        schedule: "0 18 * * 1-5"  # Shutdown at 6 PM weekdays
        exceptions: ['critical-dev-cluster']
      
      staging:
        enabled: true
        schedule: "0 20 * * 1-5"  # Shutdown at 8 PM weekdays
```

## Step 9: Documentation and Onboarding

### Create Documentation Site

```yaml
# docs/index.md
# Company Internal Developer Platform

Welcome to the Company IDP powered by Backstage with integrated Spot Ocean management.

## Quick Links

- [Getting Started](getting-started.md)
- [Ocean Cluster Management](ocean-clusters.md)
- [Cost Attribution Guide](cost-attribution.md)
- [Optimization Policies](optimization.md)

## Features

### Infrastructure Management
- Real-time cluster monitoring
- Automated cost optimization  
- Resource governance policies
- Multi-environment support

### Developer Experience
- Self-service infrastructure
- Cost visibility per team
- Automated compliance checks
- Integrated documentation
```

### Team Onboarding Guide

```markdown
# docs/onboarding.md
# Team Onboarding Guide

## For Platform Teams

1. **Access Setup**
   - Request Backstage access via ServiceNow
   - Join `#platform-engineering` Slack channel
   - Complete security training

2. **Ocean Cluster Management**
   - Review optimization policies
   - Understand cost attribution
   - Learn approval workflows

3. **Tools and Dashboards**
   - Backstage catalog navigation
   - Cost analysis dashboards
   - Real-time monitoring

## For Development Teams

1. **Understanding Your Costs**
   - View team cost attribution
   - Analyze service-level costs
   - Set up cost alerts

2. **Resource Optimization**
   - Review development cluster limits
   - Understand auto-shutdown policies
   - Request production resources

3. **Best Practices**
   - Resource tagging standards
   - Environment naming conventions
   - Cost-effective development
```

## Step 10: Testing and Validation

### Integration Testing

Create comprehensive test suite:

```bash
# scripts/integration-test.sh
#!/bin/bash

set -e

echo "Running Backstage Spot Ocean Integration Tests..."

# Test 1: Verify Spot Ocean provider loads
echo "Testing provider registration..."
curl -f http://localhost:7007/api/catalog/locations | grep -q "spot-ocean"

# Test 2: Verify entities are discovered
echo "Testing entity discovery..."
CLUSTER_COUNT=$(curl -s http://localhost:7007/api/catalog/entities?filter=kind=resource,spec.type=ocean-cluster | jq '.length')
if [ "$CLUSTER_COUNT" -lt 1 ]; then
  echo "ERROR: No Ocean clusters discovered"
  exit 1
fi

# Test 3: Verify cost attribution API
echo "Testing cost attribution..."
curl -f http://localhost:7007/api/spot-ocean/costs/attribution

# Test 4: Verify optimization policies
echo "Testing optimization policies..."
curl -f http://localhost:7007/api/spot-ocean/optimization/policies

echo "All tests passed!"
```

### Load Testing

```bash
# scripts/load-test.sh
#!/bin/bash

# Test concurrent dashboard loads
echo "Running load tests..."

for i in {1..10}; do
  curl -s http://localhost:7007/api/spot-ocean/clusters/o-test-123/metrics &
done

wait
echo "Load test completed"
```

## Conclusion

You now have a complete, production-ready Backstage IDP with comprehensive Spot Ocean integration. The platform provides:

- **Cost Visibility**: Team and service-level cost attribution
- **Resource Optimization**: Automated right-sizing and cost savings
- **Real-time Monitoring**: Live cluster status and performance metrics
- **Governance**: Policy-driven resource management and approval workflows
- **Developer Experience**: Self-service infrastructure with built-in best practices

### Next Steps

1. **Customize Policies**: Adapt optimization policies to your specific needs
2. **Integrate CI/CD**: Connect with your deployment pipelines
3. **Expand Monitoring**: Add custom metrics and dashboards
4. **Train Teams**: Conduct onboarding sessions for development teams
5. **Iterate**: Gather feedback and continuously improve the platform

This foundation provides everything needed to scale your infrastructure management while maintaining cost efficiency and developer productivity.