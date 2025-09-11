import { OptimizationPolicyManager, DEFAULT_OPTIMIZATION_POLICIES } from '../src/optimization/OptimizationPolicies';
import { OptimizationPolicy } from '../src/optimization/ResourceOptimizer';

describe('OptimizationPolicyManager', () => {
  let policyManager: OptimizationPolicyManager;

  beforeEach(() => {
    policyManager = new OptimizationPolicyManager();
  });

  describe('constructor', () => {
    it('should initialize with default policies', () => {
      const policies = policyManager.getAllPolicies();
      expect(policies).toHaveLength(DEFAULT_OPTIMIZATION_POLICIES.length);
    });

    it('should accept custom configuration', () => {
      const customConfig = {
        enableAutoOptimization: false,
        policies: [DEFAULT_OPTIMIZATION_POLICIES[0]],
      };
      
      const customManager = new OptimizationPolicyManager(customConfig);
      const config = customManager.getConfig();
      
      expect(config.enableAutoOptimization).toBe(false);
      expect(customManager.getAllPolicies()).toHaveLength(1);
    });
  });

  describe('getPolicy', () => {
    it('should return correct policy for environment', () => {
      const devPolicy = policyManager.getPolicy('dev');
      expect(devPolicy.environment).toBe('dev');
    });

    it('should return default policy for unknown environment', () => {
      const unknownPolicy = policyManager.getPolicy('unknown-env');
      expect(unknownPolicy.environment).toBe('unknown');
    });
  });

  describe('addPolicy', () => {
    it('should add new policy', () => {
      const newPolicy: OptimizationPolicy = {
        environment: 'custom',
        resourceLimits: {
          maxCpuCores: 2,
          maxMemoryGb: 4,
          maxInstanceCount: 3,
          allowedInstanceTypes: ['t3.micro'],
          spotPercentageMin: 90,
        },
        autoApply: true,
        requiresApproval: false,
      };

      policyManager.addPolicy(newPolicy);
      const retrievedPolicy = policyManager.getPolicy('custom');
      
      expect(retrievedPolicy).toEqual(newPolicy);
    });

    it('should replace existing policy', () => {
      const originalPolicy = policyManager.getPolicy('dev');
      const updatedPolicy: OptimizationPolicy = {
        ...originalPolicy,
        resourceLimits: {
          ...originalPolicy.resourceLimits,
          maxCpuCores: 99,
        },
      };

      policyManager.addPolicy(updatedPolicy);
      const retrievedPolicy = policyManager.getPolicy('dev');
      
      expect(retrievedPolicy.resourceLimits.maxCpuCores).toBe(99);
    });
  });

  describe('removePolicy', () => {
    it('should remove existing policy', () => {
      const initialCount = policyManager.getAllPolicies().length;
      const removed = policyManager.removePolicy('dev');
      
      expect(removed).toBe(true);
      expect(policyManager.getAllPolicies()).toHaveLength(initialCount - 1);
      
      // Should now return default policy
      const devPolicy = policyManager.getPolicy('dev');
      expect(devPolicy.environment).toBe('unknown');
    });

    it('should return false for non-existent policy', () => {
      const removed = policyManager.removePolicy('non-existent');
      expect(removed).toBe(false);
    });
  });

  describe('updatePolicy', () => {
    it('should update existing policy', () => {
      const success = policyManager.updatePolicy('dev', {
        resourceLimits: {
          maxCpuCores: 8,
          maxMemoryGb: 16,
          maxInstanceCount: 10,
          allowedInstanceTypes: ['t3.*', 'm5.*'],
          spotPercentageMin: 75,
        },
      });

      expect(success).toBe(true);
      
      const updatedPolicy = policyManager.getPolicy('dev');
      expect(updatedPolicy.resourceLimits.maxCpuCores).toBe(8);
      expect(updatedPolicy.resourceLimits.maxMemoryGb).toBe(16);
    });

    it('should return false for non-existent policy', () => {
      const success = policyManager.updatePolicy('non-existent', {
        autoApply: false,
      });

      expect(success).toBe(false);
    });
  });

  describe('validatePolicy', () => {
    it('should validate correct policy', () => {
      const validPolicy: OptimizationPolicy = {
        environment: 'test',
        resourceLimits: {
          maxCpuCores: 4,
          maxMemoryGb: 8,
          maxInstanceCount: 5,
          allowedInstanceTypes: ['t3.small'],
          spotPercentageMin: 80,
        },
        autoApply: true,
        requiresApproval: false,
      };

      const errors = policyManager.validatePolicy(validPolicy);
      expect(errors).toHaveLength(0);
    });

    it('should detect missing environment', () => {
      const invalidPolicy = {
        resourceLimits: {
          maxCpuCores: 4,
          maxMemoryGb: 8,
          maxInstanceCount: 5,
          allowedInstanceTypes: ['t3.small'],
          spotPercentageMin: 80,
        },
        autoApply: true,
        requiresApproval: false,
      } as OptimizationPolicy;

      const errors = policyManager.validatePolicy(invalidPolicy);
      expect(errors).toContain('Environment is required');
    });

    it('should detect invalid resource limits', () => {
      const invalidPolicy: OptimizationPolicy = {
        environment: 'test',
        resourceLimits: {
          maxCpuCores: -1,
          maxMemoryGb: 0,
          maxInstanceCount: -5,
          allowedInstanceTypes: [],
          spotPercentageMin: 150,
        },
        autoApply: true,
        requiresApproval: false,
      };

      const errors = policyManager.validatePolicy(invalidPolicy);
      expect(errors).toContain('Max CPU cores must be positive');
      expect(errors).toContain('Max memory must be positive');
      expect(errors).toContain('Max instance count must be positive');
      expect(errors).toContain('At least one allowed instance type is required');
      expect(errors).toContain('Spot percentage must be between 0 and 100');
    });
  });

  describe('createDynamicPolicy', () => {
    it('should create appropriate policy for dev environment', () => {
      const policy = policyManager.createDynamicPolicy('dev');
      
      expect(policy.environment).toBe('dev');
      expect(policy.autoApply).toBe(true);
      expect(policy.requiresApproval).toBe(false);
      expect(policy.resourceLimits.spotPercentageMin).toBeGreaterThanOrEqual(80);
    });

    it('should create appropriate policy for prod environment', () => {
      const policy = policyManager.createDynamicPolicy('prod');
      
      expect(policy.environment).toBe('prod');
      expect(policy.autoApply).toBe(false);
      expect(policy.requiresApproval).toBe(true);
    });

    it('should scale resources based on environment', () => {
      const devPolicy = policyManager.createDynamicPolicy('development');
      const stagingPolicy = policyManager.createDynamicPolicy('staging');
      const prodPolicy = policyManager.createDynamicPolicy('production');

      // Dev should have smallest resources
      expect(devPolicy.resourceLimits.maxCpuCores).toBeLessThan(stagingPolicy.resourceLimits.maxCpuCores);
      expect(stagingPolicy.resourceLimits.maxCpuCores).toBeLessThan(prodPolicy.resourceLimits.maxCpuCores);

      // Dev should have more restrictive instance types
      expect(devPolicy.resourceLimits.allowedInstanceTypes).toEqual(['t3.micro', 't3.small', 't3.medium']);
      expect(prodPolicy.resourceLimits.allowedInstanceTypes).toEqual(['*']);
    });
  });

  describe('resource whitelisting/blacklisting', () => {
    beforeEach(() => {
      policyManager.updateConfig({
        whitelistedResources: ['resource-1', 'resource-2'],
        blacklistedResources: ['resource-3', 'resource-4'],
      });
    });

    it('should identify whitelisted resources', () => {
      expect(policyManager.isResourceWhitelisted('resource-1')).toBe(true);
      expect(policyManager.isResourceWhitelisted('resource-5')).toBe(false);
    });

    it('should identify blacklisted resources', () => {
      expect(policyManager.isResourceBlacklisted('resource-3')).toBe(true);
      expect(policyManager.isResourceBlacklisted('resource-1')).toBe(false);
    });
  });

  describe('import/export', () => {
    it('should export policies as JSON', () => {
      const exported = policyManager.exportPolicies();
      const parsed = JSON.parse(exported);
      
      expect(parsed.policies).toBeDefined();
      expect(Array.isArray(parsed.policies)).toBe(true);
    });

    it('should import valid policies', () => {
      const customPolicies = {
        policies: [
          {
            environment: 'imported',
            resourceLimits: {
              maxCpuCores: 2,
              maxMemoryGb: 4,
              maxInstanceCount: 2,
              allowedInstanceTypes: ['t3.nano'],
              spotPercentageMin: 95,
            },
            autoApply: true,
            requiresApproval: false,
          },
        ],
        enableAutoOptimization: false,
      };

      const success = policyManager.importPolicies(JSON.stringify(customPolicies));
      
      expect(success).toBe(true);
      expect(policyManager.getPolicy('imported').environment).toBe('imported');
      expect(policyManager.getConfig().enableAutoOptimization).toBe(false);
    });

    it('should reject invalid policies', () => {
      const invalidPolicies = {
        policies: [
          {
            environment: '',
            resourceLimits: {
              maxCpuCores: -1,
              maxMemoryGb: 0,
              maxInstanceCount: 0,
              allowedInstanceTypes: [],
              spotPercentageMin: 150,
            },
          },
        ],
      };

      const success = policyManager.importPolicies(JSON.stringify(invalidPolicies));
      expect(success).toBe(false);
    });

    it('should handle malformed JSON', () => {
      const success = policyManager.importPolicies('invalid json');
      expect(success).toBe(false);
    });
  });

  describe('getPolicySummary', () => {
    it('should return summary of all policies', () => {
      const summary = policyManager.getPolicySummary();
      
      expect(Array.isArray(summary)).toBe(true);
      expect(summary.length).toBeGreaterThan(0);
      
      const devSummary = summary.find(s => s.environment === 'dev');
      expect(devSummary).toBeDefined();
      expect(devSummary!.maxInstances).toBe(5);
      expect(devSummary!.autoApply).toBe(true);
    });
  });

  describe('DEFAULT_OPTIMIZATION_POLICIES', () => {
    it('should include dev policy with appropriate limits', () => {
      const devPolicy = DEFAULT_OPTIMIZATION_POLICIES.find(p => p.environment === 'dev');
      
      expect(devPolicy).toBeDefined();
      expect(devPolicy!.resourceLimits.maxCpuCores).toBe(4);
      expect(devPolicy!.resourceLimits.maxMemoryGb).toBe(8);
      expect(devPolicy!.resourceLimits.maxInstanceCount).toBe(5);
      expect(devPolicy!.resourceLimits.spotPercentageMin).toBe(80);
      expect(devPolicy!.autoApply).toBe(true);
      expect(devPolicy!.requiresApproval).toBe(false);
    });

    it('should include prod policy with no limits', () => {
      const prodPolicy = DEFAULT_OPTIMIZATION_POLICIES.find(p => p.environment === 'prod');
      
      expect(prodPolicy).toBeDefined();
      expect(prodPolicy!.resourceLimits.maxCpuCores).toBe(1000);
      expect(prodPolicy!.resourceLimits.allowedInstanceTypes).toEqual(['*']);
      expect(prodPolicy!.autoApply).toBe(false);
      expect(prodPolicy!.requiresApproval).toBe(true);
    });

    it('should have staging policy requiring approval', () => {
      const stagingPolicy = DEFAULT_OPTIMIZATION_POLICIES.find(p => p.environment === 'staging');
      
      expect(stagingPolicy).toBeDefined();
      expect(stagingPolicy!.requiresApproval).toBe(true);
    });
  });
});