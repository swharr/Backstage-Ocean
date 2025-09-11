import { Logger } from 'winston';
import { SpotOceanClient, OceanCluster, LaunchSpec, ElastigroupConfig } from '../client/SpotOceanClient';

export interface OptimizationPolicy {
  environment: string;
  resourceLimits: {
    maxCpuCores: number;
    maxMemoryGb: number;
    maxInstanceCount: number;
    allowedInstanceTypes: string[];
    spotPercentageMin: number;
  };
  autoApply: boolean;
  requiresApproval: boolean;
}

export interface EnvironmentContext {
  environment: 'dev' | 'staging' | 'prod' | 'test' | 'unknown';
  source: 'branch' | 'tag' | 'pipeline' | 'explicit' | 'inferred';
  confidence: 'high' | 'medium' | 'low';
  metadata: {
    branchName?: string;
    pipelineName?: string;
    commitSha?: string;
    tags?: string[];
    namespace?: string;
    labels?: Record<string, string>;
  };
}

export interface OptimizationResult {
  originalConfig: OceanCluster | LaunchSpec | ElastigroupConfig;
  optimizedConfig: OceanCluster | LaunchSpec | ElastigroupConfig;
  environment: EnvironmentContext;
  applied: boolean;
  policyMatched: OptimizationPolicy;
  estimatedSavings: {
    costReductionPercent: number;
    monthlySavingsUsd: number;
  };
  changes: Array<{
    field: string;
    originalValue: any;
    optimizedValue: any;
    reason: string;
  }>;
  requiresApproval: boolean;
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  approvalRequestId?: string;
}

export interface OptimizationConfig {
  policies: OptimizationPolicy[];
  defaultPolicy: OptimizationPolicy;
  enableAutoOptimization: boolean;
  enableApprovalWorkflow: boolean;
  costEstimationEnabled: boolean;
  whitelistedResources?: string[];
  blacklistedResources?: string[];
}

export class ResourceOptimizer {
  // private readonly _client: SpotOceanClient;
  private readonly logger: Logger;
  private readonly config: OptimizationConfig;

  constructor(
    _client: SpotOceanClient,
    logger: Logger,
    config: OptimizationConfig
  ) {
    // this._client = client;
    this.logger = logger;
    this.config = config;
  }

  async detectEnvironment(context: {
    branchName?: string;
    pipelineName?: string;
    commitSha?: string;
    tags?: string[];
    labels?: Record<string, string>;
    namespace?: string;
  }): Promise<EnvironmentContext> {
    let environment: EnvironmentContext['environment'] = 'unknown';
    let source: EnvironmentContext['source'] = 'inferred';
    let confidence: EnvironmentContext['confidence'] = 'low';

    // Check explicit labels first (highest confidence)
    if (context.labels?.environment) {
      const env = context.labels.environment.toLowerCase();
      if (['prod', 'production'].includes(env)) {
        environment = 'prod';
        source = 'explicit';
        confidence = 'high';
      } else if (['dev', 'development'].includes(env)) {
        environment = 'dev';
        source = 'explicit';
        confidence = 'high';
      } else if (['staging', 'stage'].includes(env)) {
        environment = 'staging';
        source = 'explicit';
        confidence = 'high';
      } else if (['test', 'testing'].includes(env)) {
        environment = 'test';
        source = 'explicit';
        confidence = 'high';
      }
    }

    // Check pipeline name (high confidence)
    if (environment === 'unknown' && context.pipelineName) {
      const pipeline = context.pipelineName.toLowerCase();
      if (pipeline.includes('prod')) {
        environment = 'prod';
        source = 'pipeline';
        confidence = 'high';
      } else if (pipeline.includes('staging') || pipeline.includes('stage')) {
        environment = 'staging';
        source = 'pipeline';
        confidence = 'high';
      } else if (pipeline.includes('dev')) {
        environment = 'dev';
        source = 'pipeline';
        confidence = 'medium';
      } else if (pipeline.includes('test')) {
        environment = 'test';
        source = 'pipeline';
        confidence = 'medium';
      }
    }

    // Check branch name (medium confidence)
    if (environment === 'unknown' && context.branchName) {
      const branch = context.branchName.toLowerCase();
      if (['main', 'master', 'production'].includes(branch)) {
        environment = 'prod';
        source = 'branch';
        confidence = 'medium';
      } else if (branch.includes('staging') || branch.includes('stage')) {
        environment = 'staging';
        source = 'branch';
        confidence = 'medium';
      } else if (branch.includes('dev') || branch === 'develop') {
        environment = 'dev';
        source = 'branch';
        confidence = 'medium';
      } else if (branch.includes('test') || branch.includes('feature/')) {
        environment = 'test';
        source = 'branch';
        confidence = 'low';
      }
    }

    // Check namespace (medium confidence)
    if (environment === 'unknown' && context.namespace) {
      const namespace = context.namespace.toLowerCase();
      if (namespace.includes('prod')) {
        environment = 'prod';
        source = 'inferred';
        confidence = 'medium';
      } else if (namespace.includes('staging') || namespace.includes('stage')) {
        environment = 'staging';
        source = 'inferred';
        confidence = 'medium';
      } else if (namespace.includes('dev')) {
        environment = 'dev';
        source = 'inferred';
        confidence = 'low';
      }
    }

    // Check tags (low confidence)
    if (environment === 'unknown' && context.tags) {
      for (const tag of context.tags) {
        const tagLower = tag.toLowerCase();
        if (tagLower.includes('prod')) {
          environment = 'prod';
          source = 'tag';
          confidence = 'low';
          break;
        } else if (tagLower.includes('staging') || tagLower.includes('stage')) {
          environment = 'staging';
          source = 'tag';
          confidence = 'low';
          break;
        }
      }
    }

    // Default to dev for unknown environments
    if (environment === 'unknown') {
      environment = 'dev';
      confidence = 'low';
    }

    return {
      environment,
      source,
      confidence,
      metadata: context,
    };
  }

  private getOptimizationPolicy(environment: string): OptimizationPolicy {
    const policy = this.config.policies.find(p => p.environment === environment);
    return policy || this.config.defaultPolicy;
  }

  async optimizeOceanCluster(
    cluster: OceanCluster,
    environmentContext: EnvironmentContext
  ): Promise<OptimizationResult> {
    const policy = this.getOptimizationPolicy(environmentContext.environment);
    const changes: OptimizationResult['changes'] = [];
    const optimizedCluster = JSON.parse(JSON.stringify(cluster)) as OceanCluster;

    // Optimize capacity
    if (cluster.capacity && environmentContext.environment !== 'prod') {
      const originalTarget = cluster.capacity.target;
      const originalMax = cluster.capacity.maximum;
      
      const optimizedTarget = Math.min(originalTarget, Math.ceil(policy.resourceLimits.maxInstanceCount * 0.5));
      const optimizedMax = Math.min(originalMax, policy.resourceLimits.maxInstanceCount);

      if (optimizedTarget < originalTarget && optimizedCluster.capacity) {
        optimizedCluster.capacity.target = optimizedTarget;
        changes.push({
          field: 'capacity.target',
          originalValue: originalTarget,
          optimizedValue: optimizedTarget,
          reason: `Reduced target capacity for ${environmentContext.environment} environment`,
        });
      }

      if (optimizedMax < originalMax && optimizedCluster.capacity) {
        optimizedCluster.capacity.maximum = optimizedMax;
        changes.push({
          field: 'capacity.maximum',
          originalValue: originalMax,
          optimizedValue: optimizedMax,
          reason: `Reduced maximum capacity for ${environmentContext.environment} environment`,
        });
      }
    }

    // Optimize spot percentage
    if (cluster.strategy?.spotPercentage && cluster.strategy.spotPercentage < policy.resourceLimits.spotPercentageMin) {
      const originalSpotPercentage = cluster.strategy.spotPercentage;
      const optimizedSpotPercentage = policy.resourceLimits.spotPercentageMin;
      
      if (!optimizedCluster.strategy) optimizedCluster.strategy = {};
      optimizedCluster.strategy.spotPercentage = optimizedSpotPercentage;
      
      changes.push({
        field: 'strategy.spotPercentage',
        originalValue: originalSpotPercentage,
        optimizedValue: optimizedSpotPercentage,
        reason: `Increased spot percentage to reduce costs in ${environmentContext.environment}`,
      });
    }

    // Filter instance types
    if (cluster.compute?.instanceTypes?.whitelist) {
      const originalTypes = cluster.compute.instanceTypes.whitelist;
      const allowedTypes = originalTypes.filter(type => 
        policy.resourceLimits.allowedInstanceTypes.some(allowed => 
          type.includes(allowed) || this.isInstanceTypeAllowed(type, policy.resourceLimits.allowedInstanceTypes)
        )
      );

      if (allowedTypes.length < originalTypes.length && allowedTypes.length > 0) {
        if (!optimizedCluster.compute) optimizedCluster.compute = {};
        if (!optimizedCluster.compute.instanceTypes) optimizedCluster.compute.instanceTypes = {};
        optimizedCluster.compute.instanceTypes.whitelist = allowedTypes;

        changes.push({
          field: 'compute.instanceTypes.whitelist',
          originalValue: originalTypes,
          optimizedValue: allowedTypes,
          reason: `Restricted to cost-effective instance types for ${environmentContext.environment}`,
        });
      }
    }

    const estimatedSavings = this.calculateSavings(cluster, optimizedCluster, environmentContext);
    const requiresApproval = policy.requiresApproval && changes.length > 0;

    return {
      originalConfig: cluster,
      optimizedConfig: optimizedCluster,
      environment: environmentContext,
      applied: policy.autoApply && !requiresApproval,
      policyMatched: policy,
      estimatedSavings,
      changes,
      requiresApproval,
    };
  }

  async optimizeLaunchSpec(
    launchSpec: LaunchSpec,
    environmentContext: EnvironmentContext
  ): Promise<OptimizationResult> {
    const policy = this.getOptimizationPolicy(environmentContext.environment);
    const changes: OptimizationResult['changes'] = [];
    const optimizedSpec = JSON.parse(JSON.stringify(launchSpec)) as LaunchSpec;

    // Optimize instance types
    if (launchSpec.instanceTypes && environmentContext.environment !== 'prod') {
      const originalTypes = launchSpec.instanceTypes;
      const allowedTypes = originalTypes.filter(type => 
        policy.resourceLimits.allowedInstanceTypes.some(allowed => 
          type.includes(allowed) || this.isInstanceTypeAllowed(type, policy.resourceLimits.allowedInstanceTypes)
        )
      );

      if (allowedTypes.length < originalTypes.length && allowedTypes.length > 0) {
        optimizedSpec.instanceTypes = allowedTypes;
        changes.push({
          field: 'instanceTypes',
          originalValue: originalTypes,
          optimizedValue: allowedTypes,
          reason: `Restricted to smaller instance types for ${environmentContext.environment}`,
        });
      }
    }

    // Optimize root volume size
    if (launchSpec.rootVolumeSize && launchSpec.rootVolumeSize > 50 && environmentContext.environment !== 'prod') {
      const originalSize = launchSpec.rootVolumeSize;
      const optimizedSize = Math.min(originalSize, 50); // 50GB max for non-prod
      
      if (optimizedSize < originalSize) {
        optimizedSpec.rootVolumeSize = optimizedSize;
        changes.push({
          field: 'rootVolumeSize',
          originalValue: originalSize,
          optimizedValue: optimizedSize,
          reason: `Reduced root volume size for ${environmentContext.environment}`,
        });
      }
    }

    // Optimize headroom
    if (launchSpec.autoScale?.headrooms && environmentContext.environment !== 'prod') {
      const originalHeadrooms = launchSpec.autoScale.headrooms;
      const optimizedHeadrooms = originalHeadrooms.map(headroom => ({
        ...headroom,
        cpuPerUnit: headroom.cpuPerUnit ? Math.min(headroom.cpuPerUnit, policy.resourceLimits.maxCpuCores * 1000) : headroom.cpuPerUnit,
        memoryPerUnit: headroom.memoryPerUnit ? Math.min(headroom.memoryPerUnit, policy.resourceLimits.maxMemoryGb * 1024) : headroom.memoryPerUnit,
        numOfUnits: headroom.numOfUnits ? Math.min(headroom.numOfUnits, 2) : headroom.numOfUnits, // Limit headroom units
      }));

      const hasChanges = originalHeadrooms.some((orig, i) => 
        orig.cpuPerUnit !== optimizedHeadrooms[i].cpuPerUnit ||
        orig.memoryPerUnit !== optimizedHeadrooms[i].memoryPerUnit ||
        orig.numOfUnits !== optimizedHeadrooms[i].numOfUnits
      );

      if (hasChanges) {
        if (!optimizedSpec.autoScale) optimizedSpec.autoScale = {};
        optimizedSpec.autoScale.headrooms = optimizedHeadrooms;
        changes.push({
          field: 'autoScale.headrooms',
          originalValue: originalHeadrooms,
          optimizedValue: optimizedHeadrooms,
          reason: `Reduced headroom for ${environmentContext.environment}`,
        });
      }
    }

    const estimatedSavings = this.calculateSavings(launchSpec, optimizedSpec, environmentContext);
    const requiresApproval = policy.requiresApproval && changes.length > 0;

    return {
      originalConfig: launchSpec,
      optimizedConfig: optimizedSpec,
      environment: environmentContext,
      applied: policy.autoApply && !requiresApproval,
      policyMatched: policy,
      estimatedSavings,
      changes,
      requiresApproval,
    };
  }

  async optimizeElastigroup(
    elastigroup: ElastigroupConfig,
    environmentContext: EnvironmentContext
  ): Promise<OptimizationResult> {
    const policy = this.getOptimizationPolicy(environmentContext.environment);
    const changes: OptimizationResult['changes'] = [];
    const optimizedGroup = JSON.parse(JSON.stringify(elastigroup)) as ElastigroupConfig;

    // Optimize capacity
    if (environmentContext.environment !== 'prod') {
      const originalTarget = elastigroup.capacity.target;
      const originalMax = elastigroup.capacity.maximum;
      
      const optimizedTarget = Math.min(originalTarget, Math.ceil(policy.resourceLimits.maxInstanceCount * 0.5));
      const optimizedMax = Math.min(originalMax, policy.resourceLimits.maxInstanceCount);

      if (optimizedTarget < originalTarget) {
        optimizedGroup.capacity.target = optimizedTarget;
        changes.push({
          field: 'capacity.target',
          originalValue: originalTarget,
          optimizedValue: optimizedTarget,
          reason: `Reduced target capacity for ${environmentContext.environment}`,
        });
      }

      if (optimizedMax < originalMax) {
        optimizedGroup.capacity.maximum = optimizedMax;
        changes.push({
          field: 'capacity.maximum',
          originalValue: originalMax,
          optimizedValue: optimizedMax,
          reason: `Reduced maximum capacity for ${environmentContext.environment}`,
        });
      }
    }

    // Optimize instance types
    if (elastigroup.compute.instanceTypes.spot) {
      const originalSpotTypes = elastigroup.compute.instanceTypes.spot;
      const allowedSpotTypes = originalSpotTypes.filter(type => 
        policy.resourceLimits.allowedInstanceTypes.some(allowed => 
          type.includes(allowed) || this.isInstanceTypeAllowed(type, policy.resourceLimits.allowedInstanceTypes)
        )
      );

      if (allowedSpotTypes.length < originalSpotTypes.length && allowedSpotTypes.length > 0) {
        optimizedGroup.compute.instanceTypes.spot = allowedSpotTypes;
        changes.push({
          field: 'compute.instanceTypes.spot',
          originalValue: originalSpotTypes,
          optimizedValue: allowedSpotTypes,
          reason: `Restricted to cost-effective spot instances for ${environmentContext.environment}`,
        });
      }
    }

    // Optimize on-demand instance type
    const onDemandType = elastigroup.compute.instanceTypes.ondemand;
    if (!policy.resourceLimits.allowedInstanceTypes.some(allowed => 
        onDemandType.includes(allowed) || this.isInstanceTypeAllowed(onDemandType, policy.resourceLimits.allowedInstanceTypes)
      )) {
      const optimizedOnDemand = this.findSmallerInstanceType(onDemandType, policy.resourceLimits.allowedInstanceTypes);
      if (optimizedOnDemand && optimizedOnDemand !== onDemandType) {
        optimizedGroup.compute.instanceTypes.ondemand = optimizedOnDemand;
        changes.push({
          field: 'compute.instanceTypes.ondemand',
          originalValue: onDemandType,
          optimizedValue: optimizedOnDemand,
          reason: `Downsized on-demand instance for ${environmentContext.environment}`,
        });
      }
    }

    const estimatedSavings = this.calculateSavings(elastigroup, optimizedGroup, environmentContext);
    const requiresApproval = policy.requiresApproval && changes.length > 0;

    return {
      originalConfig: elastigroup,
      optimizedConfig: optimizedGroup,
      environment: environmentContext,
      applied: policy.autoApply && !requiresApproval,
      policyMatched: policy,
      estimatedSavings,
      changes,
      requiresApproval,
    };
  }

  private isInstanceTypeAllowed(instanceType: string, allowedTypes: string[]): boolean {
    // Check if instance type matches allowed patterns
    return allowedTypes.some(allowed => {
      if (allowed.includes('*')) {
        const pattern = allowed.replace('*', '.*');
        return new RegExp(pattern).test(instanceType);
      }
      return instanceType.startsWith(allowed);
    });
  }

  private findSmallerInstanceType(currentType: string, allowedTypes: string[]): string | null {
    // Simple mapping to smaller instance types
    const downsizeMap: Record<string, string> = {
      'c5.large': 'c5.small',
      'c5.xlarge': 'c5.large',
      'c5.2xlarge': 'c5.xlarge',
      'c5.4xlarge': 'c5.2xlarge',
      'm5.large': 'm5.small',
      'm5.xlarge': 'm5.large',
      'm5.2xlarge': 'm5.xlarge',
      'm5.4xlarge': 'm5.2xlarge',
      'r5.large': 'r5.small',
      'r5.xlarge': 'r5.large',
      'r5.2xlarge': 'r5.xlarge',
    };

    const smaller = downsizeMap[currentType];
    if (smaller && this.isInstanceTypeAllowed(smaller, allowedTypes)) {
      return smaller;
    }

    // Find the smallest allowed type in the same family
    const family = currentType.split('.')[0];
    const familyTypes = allowedTypes.filter(type => type.startsWith(family));
    return familyTypes.length > 0 ? familyTypes[0] : null;
  }

  private calculateSavings(
    original: OceanCluster | LaunchSpec | ElastigroupConfig,
    optimized: OceanCluster | LaunchSpec | ElastigroupConfig,
    _environmentContext: EnvironmentContext
  ): { costReductionPercent: number; monthlySavingsUsd: number } {
    // Simplified cost calculation - in reality, you'd use actual pricing data
    let originalCost = 1000; // Base monthly cost estimate
    let optimizedCost = 1000;

    // Calculate savings based on capacity changes
    if ('capacity' in original && 'capacity' in optimized) {
      const originalCapacity = original.capacity?.target || 1;
      const optimizedCapacity = optimized.capacity?.target || 1;
      
      originalCost *= originalCapacity;
      optimizedCost *= optimizedCapacity;
    }

    // Factor in instance type changes (smaller instances = lower cost)
    // This is a simplified calculation - real implementation would use AWS pricing API
    const costReductionPercent = Math.round(((originalCost - optimizedCost) / originalCost) * 100);
    const monthlySavingsUsd = Math.round(originalCost - optimizedCost);

    return {
      costReductionPercent: Math.max(0, costReductionPercent),
      monthlySavingsUsd: Math.max(0, monthlySavingsUsd),
    };
  }

  async createApprovalRequest(optimizationResult: OptimizationResult): Promise<string> {
    // In a real implementation, this would integrate with your approval system
    // For now, return a mock approval request ID
    const requestId = `opt-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    this.logger.info(`Created approval request ${requestId} for resource optimization`, {
      environment: optimizationResult.environment.environment,
      resourceType: optimizationResult.originalConfig.id,
      estimatedSavings: optimizationResult.estimatedSavings,
    });

    return requestId;
  }
}