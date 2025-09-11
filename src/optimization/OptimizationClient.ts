import { SpotOceanClient, OceanCluster, LaunchSpec, ElastigroupConfig } from '../client/SpotOceanClient';
import { ResourceOptimizer, OptimizationResult } from './ResourceOptimizer';
import { OptimizationPolicyManager, DEFAULT_OPTIMIZATION_CONFIG } from './OptimizationPolicies';
import { ResourceRequestInterceptor, InterceptorConfig, RequestContext, InterceptionResult } from './RequestInterceptor';
import { Logger } from 'winston';

export interface OptimizationClientConfig {
  spotOceanClient: SpotOceanClient;
  logger: Logger;
  optimizationConfig?: typeof DEFAULT_OPTIMIZATION_CONFIG;
  interceptorConfig?: InterceptorConfig;
  enableOptimization?: boolean;
  enableInterception?: boolean;
}

export interface OptimizationSummary {
  totalResourcesOptimized: number;
  totalSavingsPercent: number;
  totalMonthlySavingsUsd: number;
  optimizationsByEnvironment: Record<string, {
    count: number;
    savingsPercent: number;
    savingsUsd: number;
  }>;
  optimizationsByResourceType: Record<string, {
    count: number;
    savingsPercent: number;
    savingsUsd: number;
  }>;
  recentOptimizations: OptimizationResult[];
}

export interface BatchOptimizationRequest {
  resources: Array<{
    id: string;
    type: 'ocean-cluster' | 'launch-spec' | 'elastigroup';
    config: OceanCluster | LaunchSpec | ElastigroupConfig;
  }>;
  environmentOverride?: string;
  requestContext?: RequestContext;
  dryRun?: boolean;
}

export interface BatchOptimizationResult {
  totalProcessed: number;
  totalOptimized: number;
  totalSavings: {
    costReductionPercent: number;
    monthlySavingsUsd: number;
  };
  results: OptimizationResult[];
  errors: Array<{
    resourceId: string;
    error: string;
  }>;
}

export class OptimizationClient {
  private readonly spotClient: SpotOceanClient;
  private readonly optimizer: ResourceOptimizer;
  private readonly policyManager: OptimizationPolicyManager;
  private readonly interceptor: ResourceRequestInterceptor;
  private readonly logger: Logger;
  private readonly config: OptimizationClientConfig;

  constructor(config: OptimizationClientConfig) {
    this.config = config;
    this.spotClient = config.spotOceanClient;
    this.logger = config.logger;
    
    this.policyManager = new OptimizationPolicyManager(config.optimizationConfig);
    
    this.optimizer = new ResourceOptimizer(
      this.spotClient,
      this.logger,
      this.policyManager.getConfig()
    );

    this.interceptor = new ResourceRequestInterceptor(
      this.spotClient,
      this.optimizer,
      this.policyManager,
      this.logger,
      config.interceptorConfig || { enableInterception: true, enableAutoApproval: true }
    );
  }

  // Main optimization methods
  async optimizeOceanCluster(
    clusterId: string,
    environmentOverride?: string,
    requestContext?: RequestContext
  ): Promise<OptimizationResult> {
    const cluster = await this.spotClient.getOceanCluster(clusterId);
    if (!cluster) {
      throw new Error(`Ocean cluster ${clusterId} not found`);
    }

    const environmentContext = environmentOverride
      ? { environment: environmentOverride as any, source: 'explicit' as const, confidence: 'high' as const, metadata: {} }
      : await this.optimizer.detectEnvironment(requestContext?.kubernetesContext || {});

    return this.optimizer.optimizeOceanCluster(cluster, environmentContext);
  }

  async optimizeLaunchSpec(
    launchSpecId: string,
    environmentOverride?: string,
    requestContext?: RequestContext
  ): Promise<OptimizationResult> {
    // Get all clusters to find the launch spec
    const clusters = await this.spotClient.getOceanClusters();
    let launchSpec: LaunchSpec | null = null;

    for (const cluster of clusters) {
      const specs = await this.spotClient.getLaunchSpecs(cluster.id);
      launchSpec = specs.find(spec => spec.id === launchSpecId) || null;
      if (launchSpec) break;
    }

    if (!launchSpec) {
      throw new Error(`Launch spec ${launchSpecId} not found`);
    }

    const environmentContext = environmentOverride
      ? { environment: environmentOverride as any, source: 'explicit' as const, confidence: 'high' as const, metadata: {} }
      : await this.optimizer.detectEnvironment(requestContext?.kubernetesContext || {});

    return this.optimizer.optimizeLaunchSpec(launchSpec, environmentContext);
  }

  async optimizeElastigroup(
    elastigroupId: string,
    environmentOverride?: string,
    requestContext?: RequestContext
  ): Promise<OptimizationResult> {
    const elastigroup = await this.spotClient.getElastigroup(elastigroupId);
    if (!elastigroup) {
      throw new Error(`Elastigroup ${elastigroupId} not found`);
    }

    const environmentContext = environmentOverride
      ? { environment: environmentOverride as any, source: 'explicit' as const, confidence: 'high' as const, metadata: {} }
      : await this.optimizer.detectEnvironment(requestContext?.kubernetesContext || {});

    return this.optimizer.optimizeElastigroup(elastigroup, environmentContext);
  }

  // Batch optimization
  async batchOptimize(request: BatchOptimizationRequest): Promise<BatchOptimizationResult> {
    const results: OptimizationResult[] = [];
    const errors: Array<{ resourceId: string; error: string }> = [];
    
    let totalSavingsPercent = 0;
    let totalSavingsUsd = 0;
    let optimizedCount = 0;

    for (const resource of request.resources) {
      try {
        let result: OptimizationResult;
        
        const environmentContext = request.environmentOverride
          ? { environment: request.environmentOverride as any, source: 'explicit' as const, confidence: 'high' as const, metadata: {} }
          : await this.optimizer.detectEnvironment(request.requestContext?.kubernetesContext || {});

        switch (resource.type) {
          case 'ocean-cluster':
            result = await this.optimizer.optimizeOceanCluster(resource.config as OceanCluster, environmentContext);
            break;
          case 'launch-spec':
            result = await this.optimizer.optimizeLaunchSpec(resource.config as LaunchSpec, environmentContext);
            break;
          case 'elastigroup':
            result = await this.optimizer.optimizeElastigroup(resource.config as ElastigroupConfig, environmentContext);
            break;
          default:
            throw new Error(`Unknown resource type: ${resource.type}`);
        }

        results.push(result);

        if (result.changes.length > 0) {
          optimizedCount++;
          totalSavingsPercent += result.estimatedSavings.costReductionPercent;
          totalSavingsUsd += result.estimatedSavings.monthlySavingsUsd;
        }

        // Apply optimizations if not a dry run and auto-apply is enabled
        if (!request.dryRun && result.applied && this.config.enableOptimization) {
          await this.applyOptimization(resource.id, result);
        }

      } catch (error) {
        errors.push({
          resourceId: resource.id,
          error: error instanceof Error ? error.message : String(error),
        });
        
        this.logger.error(`Failed to optimize resource ${resource.id}`, error);
      }
    }

    const avgSavingsPercent = optimizedCount > 0 ? totalSavingsPercent / optimizedCount : 0;

    return {
      totalProcessed: request.resources.length,
      totalOptimized: optimizedCount,
      totalSavings: {
        costReductionPercent: Math.round(avgSavingsPercent * 100) / 100,
        monthlySavingsUsd: Math.round(totalSavingsUsd),
      },
      results,
      errors,
    };
  }

  // Resource interception methods
  async interceptOceanClusterRequest(
    cluster: OceanCluster,
    requestContext: RequestContext
  ): Promise<InterceptionResult> {
    if (!this.config.enableInterception) {
      return {
        intercepted: false,
        approved: true,
        appliedConfig: cluster,
        notifications: [],
      };
    }

    return this.interceptor.interceptOceanClusterRequest(cluster, requestContext);
  }

  async interceptLaunchSpecRequest(
    launchSpec: LaunchSpec,
    requestContext: RequestContext
  ): Promise<InterceptionResult> {
    if (!this.config.enableInterception) {
      return {
        intercepted: false,
        approved: true,
        appliedConfig: launchSpec,
        notifications: [],
      };
    }

    return this.interceptor.interceptLaunchSpecRequest(launchSpec, requestContext);
  }

  async interceptElastigroupRequest(
    elastigroup: ElastigroupConfig,
    requestContext: RequestContext
  ): Promise<InterceptionResult> {
    if (!this.config.enableInterception) {
      return {
        intercepted: false,
        approved: true,
        appliedConfig: elastigroup,
        notifications: [],
      };
    }

    return this.interceptor.interceptElastigroupRequest(elastigroup, requestContext);
  }

  // Analytics and reporting
  async getOptimizationSummary(timeRange?: { start: Date; end: Date }): Promise<OptimizationSummary> {
    // In a real implementation, you'd query your database/metrics store
    // For now, return mock data based on recent activity
    
    const stats = await this.interceptor.getInterceptionStats(
      timeRange || { start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), end: new Date() }
    );

    return {
      totalResourcesOptimized: stats.optimizationsApplied,
      totalSavingsPercent: 25.5, // Mock average
      totalMonthlySavingsUsd: stats.totalSavings,
      optimizationsByEnvironment: {
        dev: { count: stats.byEnvironment.dev || 0, savingsPercent: 35, savingsUsd: 8000 },
        test: { count: stats.byEnvironment.test || 0, savingsPercent: 28, savingsUsd: 4000 },
        staging: { count: stats.byEnvironment.staging || 0, savingsPercent: 20, savingsUsd: 2500 },
        prod: { count: stats.byEnvironment.prod || 0, savingsPercent: 10, savingsUsd: 500 },
      },
      optimizationsByResourceType: {
        'ocean-cluster': { count: stats.byResourceType['ocean-cluster'] || 0, savingsPercent: 30, savingsUsd: 9000 },
        'launch-spec': { count: stats.byResourceType['launch-spec'] || 0, savingsPercent: 25, savingsUsd: 5000 },
        'elastigroup': { count: stats.byResourceType['elastigroup'] || 0, savingsPercent: 20, savingsUsd: 1000 },
      },
      recentOptimizations: [], // Mock recent optimizations
    };
  }

  // Policy management
  getPolicyManager(): OptimizationPolicyManager {
    return this.policyManager;
  }

  async updateOptimizationPolicy(environment: string, policy: any): Promise<boolean> {
    return this.policyManager.updatePolicy(environment, policy);
  }

  async scanAllResources(environmentOverride?: string): Promise<BatchOptimizationResult> {
    try {
      const allResources: BatchOptimizationRequest['resources'] = [];

      // Gather all Ocean clusters
      const clusters = await this.spotClient.getOceanClusters();
      for (const cluster of clusters) {
        allResources.push({
          id: cluster.id,
          type: 'ocean-cluster',
          config: cluster,
        });

        // Gather launch specs for each cluster
        const launchSpecs = await this.spotClient.getLaunchSpecs(cluster.id);
        for (const spec of launchSpecs) {
          allResources.push({
            id: spec.id,
            type: 'launch-spec',
            config: spec,
          });
        }
      }

      // Gather all Elastigroups
      const elastigroups = await this.spotClient.getElastigroups();
      for (const group of elastigroups) {
        allResources.push({
          id: group.id,
          type: 'elastigroup',
          config: group,
        });
      }

      this.logger.info(`Scanning ${allResources.length} resources for optimization opportunities`);

      return this.batchOptimize({
        resources: allResources,
        environmentOverride,
        dryRun: true, // Default to dry run for full scans
      });

    } catch (error) {
      this.logger.error('Failed to scan all resources', error);
      throw error;
    }
  }

  private async applyOptimization(resourceId: string, result: OptimizationResult): Promise<void> {
    // In a real implementation, you'd apply the optimized configuration back to Spot Ocean
    // This would involve calling the appropriate Spot Ocean API endpoints to update the resource
    
    this.logger.info(`Applying optimization to resource ${resourceId}`, {
      environment: result.environment.environment,
      changes: result.changes.length,
      estimatedSavings: result.estimatedSavings,
    });

    // Mock the application of changes
    // In reality, you'd call:
    // - spotClient.updateOceanCluster() for clusters
    // - spotClient.updateLaunchSpec() for launch specs  
    // - spotClient.updateElastigroup() for elastigroups
  }

  async getOptimizationRecommendations(resourceId: string): Promise<{
    resourceId: string;
    resourceType: string;
    currentConfiguration: any;
    recommendations: Array<{
      category: 'capacity' | 'instance-types' | 'spot-percentage' | 'storage';
      current: any;
      recommended: any;
      impact: 'low' | 'medium' | 'high';
      estimatedSavings: number;
      description: string;
    }>;
  }> {
    // Mock recommendations - in a real implementation, you'd analyze the resource
    return {
      resourceId,
      resourceType: 'ocean-cluster',
      currentConfiguration: {},
      recommendations: [
        {
          category: 'capacity',
          current: { target: 10, maximum: 20 },
          recommended: { target: 5, maximum: 10 },
          impact: 'high',
          estimatedSavings: 500,
          description: 'Reduce capacity for non-production environment',
        },
        {
          category: 'spot-percentage',
          current: 50,
          recommended: 80,
          impact: 'medium',
          estimatedSavings: 200,
          description: 'Increase spot percentage to reduce costs',
        },
      ],
    };
  }
}