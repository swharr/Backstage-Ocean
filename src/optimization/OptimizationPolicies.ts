import { OptimizationPolicy, OptimizationConfig } from './ResourceOptimizer';

export const DEFAULT_OPTIMIZATION_POLICIES: OptimizationPolicy[] = [
  {
    environment: 'dev',
    resourceLimits: {
      maxCpuCores: 4,
      maxMemoryGb: 8,
      maxInstanceCount: 5,
      allowedInstanceTypes: ['t3.micro', 't3.small', 't3.medium', 't3.large', 'c5.large', 'm5.large'],
      spotPercentageMin: 80,
    },
    autoApply: true,
    requiresApproval: false,
  },
  {
    environment: 'test',
    resourceLimits: {
      maxCpuCores: 8,
      maxMemoryGb: 16,
      maxInstanceCount: 8,
      allowedInstanceTypes: ['t3.*', 'c5.large', 'c5.xlarge', 'm5.large', 'm5.xlarge'],
      spotPercentageMin: 75,
    },
    autoApply: true,
    requiresApproval: false,
  },
  {
    environment: 'staging',
    resourceLimits: {
      maxCpuCores: 16,
      maxMemoryGb: 32,
      maxInstanceCount: 15,
      allowedInstanceTypes: ['t3.*', 'c5.*', 'm5.*', 'r5.large', 'r5.xlarge', 'r5.2xlarge'],
      spotPercentageMin: 70,
    },
    autoApply: true,
    requiresApproval: true,
  },
  {
    environment: 'prod',
    resourceLimits: {
      maxCpuCores: 1000, // No practical limit
      maxMemoryGb: 1000, // No practical limit
      maxInstanceCount: 1000, // No practical limit
      allowedInstanceTypes: ['*'], // All instance types allowed
      spotPercentageMin: 0, // No minimum spot requirement
    },
    autoApply: false,
    requiresApproval: true,
  },
];

export const DEFAULT_OPTIMIZATION_CONFIG: OptimizationConfig = {
  policies: DEFAULT_OPTIMIZATION_POLICIES,
  defaultPolicy: {
    environment: 'unknown',
    resourceLimits: {
      maxCpuCores: 4,
      maxMemoryGb: 8,
      maxInstanceCount: 3,
      allowedInstanceTypes: ['t3.micro', 't3.small', 't3.medium'],
      spotPercentageMin: 85,
    },
    autoApply: true,
    requiresApproval: true,
  },
  enableAutoOptimization: true,
  enableApprovalWorkflow: true,
  costEstimationEnabled: true,
  whitelistedResources: [],
  blacklistedResources: [],
};

export class OptimizationPolicyManager {
  private config: OptimizationConfig;

  constructor(config?: Partial<OptimizationConfig>) {
    this.config = {
      ...DEFAULT_OPTIMIZATION_CONFIG,
      ...config,
      policies: config?.policies || DEFAULT_OPTIMIZATION_POLICIES,
    };
  }

  getPolicy(environment: string): OptimizationPolicy {
    const policy = this.config.policies.find(p => p.environment === environment);
    return policy || this.config.defaultPolicy;
  }

  addPolicy(policy: OptimizationPolicy): void {
    const existingIndex = this.config.policies.findIndex(p => p.environment === policy.environment);
    if (existingIndex >= 0) {
      this.config.policies[existingIndex] = policy;
    } else {
      this.config.policies.push(policy);
    }
  }

  removePolicy(environment: string): boolean {
    const index = this.config.policies.findIndex(p => p.environment === environment);
    if (index >= 0) {
      this.config.policies.splice(index, 1);
      return true;
    }
    return false;
  }

  updatePolicy(environment: string, updates: Partial<OptimizationPolicy>): boolean {
    const policy = this.config.policies.find(p => p.environment === environment);
    if (policy) {
      Object.assign(policy, updates);
      return true;
    }
    return false;
  }

  getAllPolicies(): OptimizationPolicy[] {
    return [...this.config.policies];
  }

  getConfig(): OptimizationConfig {
    return { ...this.config };
  }

  updateConfig(updates: Partial<OptimizationConfig>): void {
    this.config = { ...this.config, ...updates };
  }

  isResourceWhitelisted(resourceId: string): boolean {
    if (!this.config.whitelistedResources?.length) return false;
    return this.config.whitelistedResources.includes(resourceId);
  }

  isResourceBlacklisted(resourceId: string): boolean {
    if (!this.config.blacklistedResources?.length) return false;
    return this.config.blacklistedResources.includes(resourceId);
  }

  validatePolicy(policy: OptimizationPolicy): string[] {
    const errors: string[] = [];

    if (!policy.environment) {
      errors.push('Environment is required');
    }

    if (!policy.resourceLimits) {
      errors.push('Resource limits are required');
      return errors;
    }

    if (policy.resourceLimits.maxCpuCores <= 0) {
      errors.push('Max CPU cores must be positive');
    }

    if (policy.resourceLimits.maxMemoryGb <= 0) {
      errors.push('Max memory must be positive');
    }

    if (policy.resourceLimits.maxInstanceCount <= 0) {
      errors.push('Max instance count must be positive');
    }

    if (!policy.resourceLimits.allowedInstanceTypes?.length) {
      errors.push('At least one allowed instance type is required');
    }

    if (policy.resourceLimits.spotPercentageMin < 0 || policy.resourceLimits.spotPercentageMin > 100) {
      errors.push('Spot percentage must be between 0 and 100');
    }

    return errors;
  }

  createDynamicPolicy(environment: string, basePolicy?: OptimizationPolicy): OptimizationPolicy {
    const base = basePolicy || this.config.defaultPolicy;
    
    // Create a dynamic policy based on environment characteristics
    let scalingFactor = 1;
    let spotPercentage = base.resourceLimits.spotPercentageMin;
    
    switch (environment.toLowerCase()) {
      case 'dev':
      case 'development':
        scalingFactor = 0.3;
        spotPercentage = Math.max(spotPercentage, 80);
        break;
      case 'test':
      case 'testing':
        scalingFactor = 0.5;
        spotPercentage = Math.max(spotPercentage, 75);
        break;
      case 'staging':
      case 'stage':
        scalingFactor = 0.7;
        spotPercentage = Math.max(spotPercentage, 70);
        break;
      case 'prod':
      case 'production':
        scalingFactor = 1.0;
        spotPercentage = base.resourceLimits.spotPercentageMin;
        break;
      default:
        scalingFactor = 0.3; // Conservative default
        spotPercentage = 85;
    }

    return {
      environment,
      resourceLimits: {
        maxCpuCores: Math.ceil(base.resourceLimits.maxCpuCores * scalingFactor),
        maxMemoryGb: Math.ceil(base.resourceLimits.maxMemoryGb * scalingFactor),
        maxInstanceCount: Math.ceil(base.resourceLimits.maxInstanceCount * scalingFactor),
        allowedInstanceTypes: this.getInstanceTypesForScale(scalingFactor),
        spotPercentageMin: spotPercentage,
      },
      autoApply: environment !== 'prod',
      requiresApproval: environment === 'staging' || environment === 'prod',
    };
  }

  private getInstanceTypesForScale(scalingFactor: number): string[] {
    if (scalingFactor <= 0.3) {
      // Dev/Test - smallest instances
      return ['t3.micro', 't3.small', 't3.medium'];
    } else if (scalingFactor <= 0.5) {
      // Test - small to medium instances
      return ['t3.micro', 't3.small', 't3.medium', 't3.large', 'c5.large', 'm5.large'];
    } else if (scalingFactor <= 0.7) {
      // Staging - medium instances
      return ['t3.*', 'c5.large', 'c5.xlarge', 'm5.large', 'm5.xlarge', 'r5.large'];
    } else {
      // Production - all instances
      return ['*'];
    }
  }

  exportPolicies(): string {
    return JSON.stringify(this.config, null, 2);
  }

  importPolicies(json: string): boolean {
    try {
      const imported = JSON.parse(json) as OptimizationConfig;
      
      // Validate imported config
      if (!imported.policies || !Array.isArray(imported.policies)) {
        throw new Error('Invalid policies format');
      }

      // Validate each policy
      for (const policy of imported.policies) {
        const errors = this.validatePolicy(policy);
        if (errors.length > 0) {
          throw new Error(`Invalid policy for ${policy.environment}: ${errors.join(', ')}`);
        }
      }

      this.config = { ...DEFAULT_OPTIMIZATION_CONFIG, ...imported };
      return true;
    } catch (error) {
      console.error('Failed to import policies:', error);
      return false;
    }
  }

  getPolicySummary(): Array<{
    environment: string;
    maxInstances: number;
    maxCpuCores: number;
    maxMemoryGb: number;
    autoApply: boolean;
    requiresApproval: boolean;
  }> {
    return this.config.policies.map(policy => ({
      environment: policy.environment,
      maxInstances: policy.resourceLimits.maxInstanceCount,
      maxCpuCores: policy.resourceLimits.maxCpuCores,
      maxMemoryGb: policy.resourceLimits.maxMemoryGb,
      autoApply: policy.autoApply,
      requiresApproval: policy.requiresApproval,
    }));
  }
}