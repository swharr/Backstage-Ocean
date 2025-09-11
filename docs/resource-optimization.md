# Resource Optimization Module

The Resource Optimization module automatically right-sizes infrastructure requests based on environment context, providing smaller configurations for non-production environments unless explicitly marked as "prod".

## Overview

This module provides intelligent infrastructure optimization by:
- **Environment Detection**: Automatically detecting deployment environments from pipeline context, git branches, or explicit markers
- **Automatic Right-Sizing**: Downsizing resources for non-production environments based on configurable policies
- **Cost Optimization**: Increasing spot instance usage and selecting cost-effective instance types
- **Approval Workflows**: Requiring approval for production-sized resources in non-prod environments
- **Policy Management**: Flexible, environment-specific optimization policies
- **Real-time Interception**: Intercepting and modifying infrastructure requests before deployment

## Key Features

### 🔍 Smart Environment Detection
- Detects environment from multiple sources with confidence scoring
- Supports branch names, pipeline names, labels, namespaces, and tags
- Fallback hierarchy ensures reliable environment identification

### 🎯 Intelligent Resource Optimization
- CPU and memory limits based on environment
- Instance count restrictions for non-production
- Instance type filtering to cost-effective options
- Automatic spot percentage increases

### 📋 Policy-Driven Optimization
- Pre-configured policies for dev, test, staging, and production
- Customizable resource limits per environment
- Auto-approval rules and manual approval workflows

### 📊 Comprehensive Reporting
- Optimization dashboard with savings tracking
- Policy management interface
- Real-time optimization statistics

## Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│  Infrastructure │    │   Environment    │    │   Optimization  │
│     Request     │───▶│    Detection     │───▶│     Policies    │
└─────────────────┘    └──────────────────┘    └─────────────────┘
                                                         │
┌─────────────────┐    ┌──────────────────┐    ┌─────────────────┐
│   Optimized     │◀───│   Resource       │◀───│   Policy        │
│  Configuration  │    │  Optimization    │    │   Application   │
└─────────────────┘    └──────────────────┘    └─────────────────┘
```

## Configuration

### Backend Setup

```typescript
// packages/backend/src/index.ts
import { OptimizationClient, DEFAULT_OPTIMIZATION_CONFIG } from '@backstage/plugin-catalog-backend-module-spot-ocean';

const optimizationClient = new OptimizationClient({
  spotOceanClient: spotClient,
  logger: logger,
  optimizationConfig: DEFAULT_OPTIMIZATION_CONFIG,
  interceptorConfig: {
    enableInterception: true,
    enableAutoApproval: true,
    webhookUrl: process.env.OPTIMIZATION_WEBHOOK_URL,
    slackChannel: '#infrastructure-alerts',
    emailNotifications: ['devops@company.com'],
  },
  enableOptimization: true,
  enableInterception: true,
});
```

### Configuration Options

```yaml
# app-config.yaml
optimization:
  spotOcean:
    enabled: true
    policies:
      dev:
        maxCpuCores: 4
        maxMemoryGb: 8
        maxInstanceCount: 5
        allowedInstanceTypes:
          - 't3.micro'
          - 't3.small'
          - 't3.medium'
        spotPercentageMin: 80
        autoApply: true
        requiresApproval: false
      
      staging:
        maxCpuCores: 16
        maxMemoryGb: 32
        maxInstanceCount: 15
        allowedInstanceTypes:
          - 't3.*'
          - 'c5.*'
          - 'm5.*'
        spotPercentageMin: 70
        autoApply: true
        requiresApproval: true
      
      prod:
        maxCpuCores: 1000
        maxMemoryGb: 1000
        maxInstanceCount: 1000
        allowedInstanceTypes:
          - '*'
        spotPercentageMin: 0
        autoApply: false
        requiresApproval: true

    interception:
      enabled: true
      autoApproval: true
      notifications:
        webhook: ${OPTIMIZATION_WEBHOOK_URL}
        slack: '#infrastructure'
        email:
          - 'devops@company.com'
      bypass:
        users:
          - 'admin@company.com'
        serviceAccounts:
          - 'system:terraform'
          - 'ci-automation'
```

## Environment Detection

The module detects environments using multiple sources with confidence scoring:

### Detection Sources (Priority Order)

1. **Explicit Labels** (High Confidence)
   ```yaml
   labels:
     environment: "prod"  # Explicit environment marker
   ```

2. **Pipeline Names** (High Confidence)
   ```yaml
   pipeline: "production-deployment"
   pipeline: "staging-build"
   ```

3. **Branch Names** (Medium Confidence)
   ```
   main, master, production → prod
   staging, stage → staging
   develop, dev → dev
   feature/* → test
   ```

4. **Kubernetes Namespace** (Medium Confidence)
   ```
   prod-namespace → prod
   staging-ns → staging
   dev-* → dev
   ```

5. **Tags** (Low Confidence)
   ```
   tags: ["production", "v1.0.0"]
   ```

### Environment Context Example

```typescript
const context = await optimizer.detectEnvironment({
  branchName: 'main',
  pipelineName: 'production-deploy',
  labels: { environment: 'prod' },
  namespace: 'production',
});

console.log(context);
// {
//   environment: 'prod',
//   source: 'explicit',
//   confidence: 'high',
//   metadata: { ... }
// }
```

## Optimization Policies

### Default Policies

#### Development Environment
```json
{
  "environment": "dev",
  "resourceLimits": {
    "maxCpuCores": 4,
    "maxMemoryGb": 8,
    "maxInstanceCount": 5,
    "allowedInstanceTypes": ["t3.micro", "t3.small", "t3.medium"],
    "spotPercentageMin": 80
  },
  "autoApply": true,
  "requiresApproval": false
}
```

#### Staging Environment
```json
{
  "environment": "staging",
  "resourceLimits": {
    "maxCpuCores": 16,
    "maxMemoryGb": 32,
    "maxInstanceCount": 15,
    "allowedInstanceTypes": ["t3.*", "c5.*", "m5.*"],
    "spotPercentageMin": 70
  },
  "autoApply": true,
  "requiresApproval": true
}
```

#### Production Environment
```json
{
  "environment": "prod",
  "resourceLimits": {
    "maxCpuCores": 1000,
    "maxMemoryGb": 1000,
    "maxInstanceCount": 1000,
    "allowedInstanceTypes": ["*"],
    "spotPercentageMin": 0
  },
  "autoApply": false,
  "requiresApproval": true
}
```

## API Usage

### Basic Optimization

```typescript
import { OptimizationClient, ResourceOptimizer } from '@backstage/plugin-catalog-backend-module-spot-ocean';

// Optimize single resource
const result = await optimizationClient.optimizeOceanCluster(
  'o-12345', 
  'dev'  // Environment override
);

console.log(`Estimated savings: ${result.estimatedSavings.costReductionPercent}%`);
console.log(`Monthly savings: $${result.estimatedSavings.monthlySavingsUsd}`);
```

### Batch Optimization

```typescript
// Optimize multiple resources
const batchResult = await optimizationClient.batchOptimize({
  resources: [
    { id: 'o-1', type: 'ocean-cluster', config: clusterConfig },
    { id: 'ols-1', type: 'launch-spec', config: launchSpecConfig },
  ],
  environmentOverride: 'dev',
  dryRun: true,  // Preview changes without applying
});

console.log(`Total savings: $${batchResult.totalSavings.monthlySavingsUsd}/month`);
```

### Resource Interception

```typescript
// Intercept infrastructure request
const interceptionResult = await optimizationClient.interceptOceanClusterRequest(
  clusterConfig,
  {
    requestId: 'req-123',
    timestamp: new Date(),
    userId: 'developer@company.com',
    pipelineContext: {
      branchName: 'feature/new-service',
      jobName: 'deploy-dev',
    },
  }
);

if (interceptionResult.intercepted && interceptionResult.approved) {
  // Use optimized configuration
  await deployResource(interceptionResult.appliedConfig);
}
```

### Full Resource Scan

```typescript
// Scan all resources for optimization opportunities
const scanResult = await optimizationClient.scanAllResources('dev');

console.log(`Found ${scanResult.totalOptimized} optimization opportunities`);
console.log(`Potential monthly savings: $${scanResult.totalSavings.monthlySavingsUsd}`);
```

## Pipeline Integration

### GitLab CI/CD Integration

```yaml
# .gitlab-ci.yml
stages:
  - validate
  - deploy

optimize-infrastructure:
  stage: validate
  script:
    - |
      curl -X POST "$BACKSTAGE_API/optimization/intercept" \
        -H "Content-Type: application/json" \
        -d '{
          "resourceConfig": "'$CLUSTER_CONFIG'",
          "requestContext": {
            "branchName": "'$CI_COMMIT_REF_NAME'",
            "pipelineName": "'$CI_JOB_NAME'",
            "commitSha": "'$CI_COMMIT_SHA'"
          }
        }'
```

### GitHub Actions Integration

```yaml
# .github/workflows/deploy.yml
name: Deploy Infrastructure

on:
  push:
    branches: [main, develop, staging]

jobs:
  optimize-and-deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      
      - name: Optimize Infrastructure
        run: |
          OPTIMIZATION_RESULT=$(curl -s -X POST \
            "${{ secrets.BACKSTAGE_API }}/optimization/intercept" \
            -H "Content-Type: application/json" \
            -d '{
              "resourceConfig": "${{ env.CLUSTER_CONFIG }}",
              "requestContext": {
                "branchName": "${{ github.ref_name }}",
                "pipelineName": "${{ github.workflow }}",
                "commitSha": "${{ github.sha }}"
              }
            }')
          
          echo "OPTIMIZED_CONFIG<<EOF" >> $GITHUB_ENV
          echo "$OPTIMIZATION_RESULT" | jq -r '.appliedConfig' >> $GITHUB_ENV
          echo "EOF" >> $GITHUB_ENV
      
      - name: Deploy Optimized Infrastructure
        run: |
          echo "$OPTIMIZED_CONFIG" | terraform apply -auto-approve -
```

### Kubernetes Admission Controller

```yaml
# optimization-admission-controller.yaml
apiVersion: admissionregistration.k8s.io/v1
kind: MutatingAdmissionWebhook
metadata:
  name: spot-optimization-webhook
webhooks:
- name: optimization.backstage.io
  clientConfig:
    service:
      name: backstage-optimization-service
      namespace: backstage
      path: "/admission/optimize"
  rules:
  - operations: ["CREATE", "UPDATE"]
    apiGroups: ["apps"]
    apiVersions: ["v1"]
    resources: ["deployments", "statefulsets"]
  admissionReviewVersions: ["v1", "v1beta1"]
```

## React Components

### Optimization Dashboard

```tsx
import { OptimizationDashboard } from '@backstage/plugin-catalog-backend-module-spot-ocean';

function InfrastructurePage() {
  const [summary, setSummary] = useState<OptimizationSummary>();

  useEffect(() => {
    fetchOptimizationSummary().then(setSummary);
  }, []);

  return (
    <OptimizationDashboard
      summary={summary}
      onRefresh={() => fetchOptimizationSummary().then(setSummary)}
      onToggleOptimization={(enabled) => updateOptimizationSettings(enabled)}
      onEnvironmentFilter={(env) => filterByEnvironment(env)}
    />
  );
}
```

### Policy Management

```tsx
import { OptimizationPolicyCard } from '@backstage/plugin-catalog-backend-module-spot-ocean';

function PolicyManagementPage() {
  return (
    <div>
      {policies.map(policy => (
        <OptimizationPolicyCard
          key={policy.environment}
          policy={policy}
          onUpdate={updatePolicy}
          onDelete={deletePolicy}
        />
      ))}
    </div>
  );
}
```

## Bypass Mechanisms

### Emergency Bypass

Add annotations to bypass optimization:

```yaml
# Kubernetes deployment
apiVersion: apps/v1
kind: Deployment
metadata:
  annotations:
    spot-optimizer/bypass: "true"
    spot-optimizer/bypass-reason: "Emergency hotfix deployment"
```

### User/Service Account Bypass

Configure trusted users and service accounts:

```typescript
const interceptorConfig = {
  bypassUsers: ['admin@company.com', 'oncall@company.com'],
  bypassServiceAccounts: ['system:terraform', 'ci-automation'],
};
```

## Monitoring and Alerting

### Optimization Metrics

```typescript
// Get optimization statistics
const stats = await optimizationClient.getOptimizationSummary({
  start: new Date('2023-01-01'),
  end: new Date('2023-12-31'),
});

console.log(`Total resources optimized: ${stats.totalResourcesOptimized}`);
console.log(`Annual savings: $${stats.totalMonthlySavingsUsd * 12}`);
```

### Webhook Notifications

```json
{
  "event": "optimization_applied",
  "resource": {
    "id": "o-12345",
    "type": "ocean-cluster",
    "name": "production-cluster"
  },
  "optimization": {
    "environment": "dev",
    "changes": [
      {
        "field": "capacity.target",
        "from": 10,
        "to": 3,
        "reason": "Reduced capacity for dev environment"
      }
    ],
    "estimatedSavings": {
      "percent": 70,
      "monthlyUsd": 1200
    }
  },
  "context": {
    "user": "developer@company.com",
    "pipeline": "deploy-dev",
    "branch": "feature/new-service"
  }
}
```

## Best Practices

### 1. Environment Classification
- Use consistent environment naming (dev, test, staging, prod)
- Implement clear branching strategies
- Tag resources appropriately

### 2. Policy Configuration
- Start with conservative policies and gradually optimize
- Monitor optimization impact and adjust thresholds
- Regularly review and update policies

### 3. Approval Workflows
- Require approval for staging and production optimizations
- Set up automated approval for trusted sources
- Implement emergency bypass procedures

### 4. Cost Monitoring
- Track optimization savings over time
- Monitor resource utilization post-optimization
- Set up alerting for significant cost changes

### 5. Team Training
- Educate teams on optimization policies
- Document bypass procedures
- Provide optimization dashboards for visibility

## Troubleshooting

### Common Issues

1. **Environment Detection Failures**
   - Verify branch naming conventions
   - Check pipeline configuration
   - Add explicit environment labels

2. **Optimization Not Applied**
   - Check policy configuration
   - Verify auto-apply settings
   - Review approval requirements

3. **Bypass Not Working**
   - Confirm bypass user/service account configuration
   - Check annotation syntax
   - Verify emergency bypass permissions

### Debug Logging

Enable debug logging for troubleshooting:

```typescript
const logger = winston.createLogger({
  level: 'debug',
  format: winston.format.json(),
});

const optimizationClient = new OptimizationClient({
  spotOceanClient,
  logger,
  // ... other config
});
```

## Migration Guide

### Enabling Optimization

1. **Phase 1: Analysis**
   - Enable optimization in read-only mode
   - Analyze optimization recommendations
   - Adjust policies based on findings

2. **Phase 2: Non-Production**
   - Enable auto-optimization for dev/test environments
   - Monitor impact and savings
   - Fine-tune policies

3. **Phase 3: Production**
   - Enable staging optimization with approval
   - Implement production policies
   - Set up monitoring and alerting

### Configuration Migration

```typescript
// Before: Manual resource sizing
const cluster = {
  capacity: { target: 20, maximum: 50 },
  instanceTypes: ['m5.2xlarge', 'c5.4xlarge'],
  spotPercentage: 0,
};

// After: Optimized configuration
const optimizedCluster = await optimizationClient.optimizeOceanCluster(
  clusterId,
  environmentFromPipeline
);
```