import { ResourceRequestInterceptor } from '../src/optimization/RequestInterceptor';
import { SpotOceanClient, OceanCluster, LaunchSpec, ElastigroupConfig } from '../src/client/SpotOceanClient';
import { OptimizationPolicyManager } from '../src/optimization/OptimizationPolicies';
import * as winston from 'winston';

jest.mock('../src/client/SpotOceanClient');
jest.mock('../src/optimization/OptimizationPolicies');

describe('ResourceRequestInterceptor', () => {
  let interceptor: ResourceRequestInterceptor;
  let mockClient: jest.Mocked<SpotOceanClient>;
  let mockPolicyManager: jest.Mocked<OptimizationPolicyManager>;
  let mockLogger: winston.Logger;

  const mockClusterRequest: OceanCluster = {
    id: 'o-12345',
    name: 'test-cluster',
    controllerClusterId: 'k8s-123',
    region: 'us-east-1',
    createdAt: '2023-01-01',
    updatedAt: '2023-01-01',
    capacity: {
      minimum: 1,
      maximum: 50,
      target: 20,
    },
    strategy: {
      spotPercentage: 60,
    },
    compute: {
      instanceTypes: {
        whitelist: ['m5.large', 'm5.xlarge', 'c5.2xlarge'],
      },
    },
  };

  const requestContext = {
    requestId: 'req-12345',
    timestamp: new Date(),
    userId: 'test-user',
    userAgent: 'backstage-client',
    ipAddress: '192.168.1.1',
  };

  beforeEach(() => {
    mockClient = {
      createApprovalRequest: jest.fn(),
    } as any;

    mockPolicyManager = {
      getPolicy: jest.fn(),
      isResourceWhitelisted: jest.fn(),
      isResourceBlacklisted: jest.fn(),
    } as any;

    mockLogger = winston.createLogger({
      level: 'silent',
      transports: [],
    });

    const config = {
      enableInterception: true,
      enableApprovalWorkflow: true,
      autoApplyThreshold: 0.8,
      requireApprovalAboveThreshold: 1000,
      whitelistedUsers: ['admin-user'],
      blacklistedUsers: ['blocked-user'],
      enableNotifications: true,
    };

    interceptor = new ResourceRequestInterceptor(
      mockClient,
      mockPolicyManager,
      mockLogger,
      config
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('interceptOceanClusterRequest', () => {
    beforeEach(() => {
      mockPolicyManager.getPolicy.mockReturnValue({
        environment: 'dev',
        resourceLimits: {
          maxCpuCores: 4,
          maxMemoryGb: 8,
          maxInstanceCount: 5,
          allowedInstanceTypes: ['t3.micro', 't3.small', 't3.medium'],
          spotPercentageMin: 80,
        },
        autoApply: true,
        requiresApproval: false,
      });
    });

    it('should intercept and optimize cluster configuration', async () => {
      const result = await interceptor.interceptOceanClusterRequest(
        mockClusterRequest,
        requestContext
      );

      expect(result.intercepted).toBe(true);
      expect(result.approved).toBe(true);
      expect(result.appliedConfig).toBeDefined();
      expect(result.optimizations).toBeDefined();
      expect(result.optimizations!.length).toBeGreaterThan(0);
    });

    it('should reduce capacity for development environments', async () => {
      const result = await interceptor.interceptOceanClusterRequest(
        mockClusterRequest,
        requestContext
      );

      expect(result.appliedConfig.capacity.maximum).toBeLessThan(
        mockClusterRequest.capacity.maximum
      );
      expect(result.appliedConfig.capacity.target).toBeLessThan(
        mockClusterRequest.capacity.target
      );
    });

    it('should increase spot percentage', async () => {
      const result = await interceptor.interceptOceanClusterRequest(
        mockClusterRequest,
        requestContext
      );

      expect(result.appliedConfig.strategy.spotPercentage).toBeGreaterThan(
        mockClusterRequest.strategy.spotPercentage!
      );
    });

    it('should filter instance types to allowed ones', async () => {
      const result = await interceptor.interceptOceanClusterRequest(
        mockClusterRequest,
        requestContext
      );

      const allowedTypes = result.appliedConfig.compute?.instanceTypes?.whitelist || [];
      const policyTypes = ['t3.micro', 't3.small', 't3.medium'];
      
      allowedTypes.forEach(type => {
        expect(policyTypes.some(allowed => 
          allowed.includes('*') ? type.startsWith(allowed.replace('*', '')) : allowed === type
        )).toBe(true);
      });
    });

    it('should bypass interception when disabled', async () => {
      const disabledInterceptor = new ResourceRequestInterceptor(
        mockClient,
        mockPolicyManager,
        mockLogger,
        { enableInterception: false }
      );

      const result = await disabledInterceptor.interceptOceanClusterRequest(
        mockClusterRequest,
        requestContext
      );

      expect(result.intercepted).toBe(false);
      expect(result.approved).toBe(true);
      expect(result.appliedConfig).toEqual(mockClusterRequest);
    });

    it('should require approval for production environments', async () => {
      mockPolicyManager.getPolicy.mockReturnValue({
        environment: 'prod',
        resourceLimits: {
          maxCpuCores: 1000,
          maxMemoryGb: 1000,
          maxInstanceCount: 100,
          allowedInstanceTypes: ['*'],
          spotPercentageMin: 70,
        },
        autoApply: false,
        requiresApproval: true,
      });

      const prodRequest = {
        ...mockClusterRequest,
        name: 'production-cluster',
      };

      const prodContext = {
        ...requestContext,
        kubernetesContext: {
          labels: { environment: 'prod' },
        },
      };

      mockClient.createApprovalRequest.mockResolvedValue('approval-req-123');

      const result = await interceptor.interceptOceanClusterRequest(
        prodRequest,
        prodContext
      );

      expect(result.intercepted).toBe(true);
      expect(result.approved).toBe(false);
      expect(result.approvalRequestId).toBe('approval-req-123');
      expect(mockClient.createApprovalRequest).toHaveBeenCalled();
    });

    it('should respect whitelisted users', async () => {
      mockPolicyManager.getPolicy.mockReturnValue({
        environment: 'prod',
        resourceLimits: {
          maxCpuCores: 1000,
          maxMemoryGb: 1000,
          maxInstanceCount: 100,
          allowedInstanceTypes: ['*'],
          spotPercentageMin: 70,
        },
        autoApply: false,
        requiresApproval: true,
      });

      const whitelistedContext = {
        ...requestContext,
        userId: 'admin-user',
      };

      const result = await interceptor.interceptOceanClusterRequest(
        mockClusterRequest,
        whitelistedContext
      );

      expect(result.approved).toBe(true);
    });

    it('should block blacklisted users', async () => {
      const blacklistedContext = {
        ...requestContext,
        userId: 'blocked-user',
      };

      const result = await interceptor.interceptOceanClusterRequest(
        mockClusterRequest,
        blacklistedContext
      );

      expect(result.intercepted).toBe(true);
      expect(result.approved).toBe(false);
      expect(result.blockReason).toContain('blocked');
    });
  });

  describe('interceptLaunchSpecRequest', () => {
    const mockLaunchSpecRequest: LaunchSpec = {
      id: 'ols-12345',
      name: 'test-launch-spec',
      oceanId: 'o-12345',
      instanceTypes: ['m5.large', 'm5.xlarge', 'c5.2xlarge'],
      rootVolumeSize: 200,
      autoScale: {
        headrooms: [{
          cpuPerUnit: 8000,
          memoryPerUnit: 16384,
          numOfUnits: 10,
        }],
      },
    };

    beforeEach(() => {
      mockPolicyManager.getPolicy.mockReturnValue({
        environment: 'dev',
        resourceLimits: {
          maxCpuCores: 4,
          maxMemoryGb: 8,
          maxInstanceCount: 5,
          allowedInstanceTypes: ['t3.micro', 't3.small', 't3.medium'],
          spotPercentageMin: 80,
        },
        autoApply: true,
        requiresApproval: false,
      });
    });

    it('should optimize launch spec configuration', async () => {
      const result = await interceptor.interceptLaunchSpecRequest(
        mockLaunchSpecRequest,
        requestContext
      );

      expect(result.intercepted).toBe(true);
      expect(result.approved).toBe(true);
      expect(result.appliedConfig).toBeDefined();
    });

    it('should reduce root volume size for development', async () => {
      const result = await interceptor.interceptLaunchSpecRequest(
        mockLaunchSpecRequest,
        requestContext
      );

      expect(result.appliedConfig.rootVolumeSize).toBeLessThan(
        mockLaunchSpecRequest.rootVolumeSize!
      );
    });

    it('should optimize headroom configuration', async () => {
      const result = await interceptor.interceptLaunchSpecRequest(
        mockLaunchSpecRequest,
        requestContext
      );

      const originalHeadroom = mockLaunchSpecRequest.autoScale?.headrooms?.[0];
      const optimizedHeadroom = result.appliedConfig.autoScale?.headrooms?.[0];

      if (originalHeadroom && optimizedHeadroom) {
        expect(optimizedHeadroom.cpuPerUnit).toBeLessThanOrEqual(4000);
        expect(optimizedHeadroom.memoryPerUnit).toBeLessThanOrEqual(8192);
        expect(optimizedHeadroom.numOfUnits).toBeLessThanOrEqual(5);
      }
    });

    it('should filter instance types', async () => {
      const result = await interceptor.interceptLaunchSpecRequest(
        mockLaunchSpecRequest,
        requestContext
      );

      const allowedTypes = ['t3.micro', 't3.small', 't3.medium'];
      result.appliedConfig.instanceTypes.forEach(type => {
        expect(allowedTypes.some(allowed => 
          type.startsWith(allowed.split('.')[0])
        )).toBe(true);
      });
    });
  });

  describe('interceptElastigroupRequest', () => {
    const mockElastigroupRequest: ElastigroupConfig = {
      id: 'sig-12345',
      name: 'test-elastigroup',
      region: 'us-east-1',
      capacity: {
        target: 20,
        minimum: 1,
        maximum: 50,
      },
      strategy: {
        risk: 100,
      },
      compute: {
        instanceTypes: {
          ondemand: 'm5.2xlarge',
          spot: ['m5.large', 'm5.xlarge', 'c5.2xlarge'],
        },
        availabilityZones: [
          { name: 'us-east-1a' },
          { name: 'us-east-1b' },
        ],
      },
    };

    beforeEach(() => {
      mockPolicyManager.getPolicy.mockReturnValue({
        environment: 'dev',
        resourceLimits: {
          maxCpuCores: 4,
          maxMemoryGb: 8,
          maxInstanceCount: 5,
          allowedInstanceTypes: ['t3.micro', 't3.small', 't3.medium'],
          spotPercentageMin: 80,
        },
        autoApply: true,
        requiresApproval: false,
      });
    });

    it('should optimize Elastigroup configuration', async () => {
      const result = await interceptor.interceptElastigroupRequest(
        mockElastigroupRequest,
        requestContext
      );

      expect(result.intercepted).toBe(true);
      expect(result.approved).toBe(true);
      expect(result.appliedConfig).toBeDefined();
    });

    it('should reduce capacity for development environments', async () => {
      const result = await interceptor.interceptElastigroupRequest(
        mockElastigroupRequest,
        requestContext
      );

      expect(result.appliedConfig.capacity.maximum).toBeLessThan(
        mockElastigroupRequest.capacity.maximum
      );
      expect(result.appliedConfig.capacity.target).toBeLessThan(
        mockElastigroupRequest.capacity.target
      );
    });

    it('should optimize instance types', async () => {
      const result = await interceptor.interceptElastigroupRequest(
        mockElastigroupRequest,
        requestContext
      );

      // On-demand should be downsized
      expect(result.appliedConfig.compute.instanceTypes.ondemand).not.toBe('m5.2xlarge');
      
      // Spot instances should be filtered
      const allowedTypes = ['t3.micro', 't3.small', 't3.medium'];
      result.appliedConfig.compute.instanceTypes.spot.forEach(type => {
        expect(allowedTypes.some(allowed => 
          type.startsWith(allowed.split('.')[0])
        )).toBe(true);
      });
    });
  });

  describe('environment detection', () => {
    it('should detect environment from labels', async () => {
      const contextWithLabels = {
        ...requestContext,
        kubernetesContext: {
          labels: { environment: 'staging' },
        },
      };

      mockPolicyManager.getPolicy.mockReturnValue({
        environment: 'staging',
        resourceLimits: {
          maxCpuCores: 8,
          maxMemoryGb: 16,
          maxInstanceCount: 10,
          allowedInstanceTypes: ['t3.*', 'm5.large'],
          spotPercentageMin: 75,
        },
        autoApply: false,
        requiresApproval: true,
      });

      mockClient.createApprovalRequest.mockResolvedValue('approval-staging-123');

      const result = await interceptor.interceptOceanClusterRequest(
        mockClusterRequest,
        contextWithLabels
      );

      expect(mockPolicyManager.getPolicy).toHaveBeenCalledWith('staging');
      expect(result.approved).toBe(false);
    });

    it('should detect environment from branch name', async () => {
      const contextWithBranch = {
        ...requestContext,
        gitContext: {
          branchName: 'main',
        },
      };

      mockPolicyManager.getPolicy.mockReturnValue({
        environment: 'prod',
        resourceLimits: {
          maxCpuCores: 1000,
          maxMemoryGb: 1000,
          maxInstanceCount: 100,
          allowedInstanceTypes: ['*'],
          spotPercentageMin: 70,
        },
        autoApply: false,
        requiresApproval: true,
      });

      const result = await interceptor.interceptOceanClusterRequest(
        mockClusterRequest,
        contextWithBranch
      );

      expect(mockPolicyManager.getPolicy).toHaveBeenCalledWith('prod');
    });

    it('should fallback to default environment', async () => {
      const result = await interceptor.interceptOceanClusterRequest(
        mockClusterRequest,
        requestContext
      );

      expect(mockPolicyManager.getPolicy).toHaveBeenCalledWith('dev');
    });
  });

  describe('notification handling', () => {
    it('should log interception events', async () => {
      const logSpy = jest.spyOn(mockLogger, 'info');

      await interceptor.interceptOceanClusterRequest(
        mockClusterRequest,
        requestContext
      );

      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('Request intercepted'),
        expect.objectContaining({
          resourceType: 'ocean-cluster',
          requestId: 'req-12345',
          userId: 'test-user',
        })
      );
    });

    it('should log approval request creation', async () => {
      mockPolicyManager.getPolicy.mockReturnValue({
        environment: 'prod',
        resourceLimits: {
          maxCpuCores: 1000,
          maxMemoryGb: 1000,
          maxInstanceCount: 100,
          allowedInstanceTypes: ['*'],
          spotPercentageMin: 70,
        },
        autoApply: false,
        requiresApproval: true,
      });

      mockClient.createApprovalRequest.mockResolvedValue('approval-123');

      const logSpy = jest.spyOn(mockLogger, 'info');

      await interceptor.interceptOceanClusterRequest(
        mockClusterRequest,
        requestContext
      );

      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('Approval request created'),
        expect.objectContaining({
          approvalRequestId: 'approval-123',
        })
      );
    });
  });

  describe('cost impact calculation', () => {
    it('should calculate estimated cost impact', async () => {
      const result = await interceptor.interceptOceanClusterRequest(
        mockClusterRequest,
        requestContext
      );

      expect(result.estimatedSavings).toBeDefined();
      expect(result.estimatedSavings!.dailySavings).toBeGreaterThanOrEqual(0);
      expect(result.estimatedSavings!.monthlySavings).toBeGreaterThanOrEqual(0);
      expect(result.estimatedSavings!.savingsPercentage).toBeGreaterThanOrEqual(0);
    });

    it('should provide cost breakdown by optimization type', async () => {
      const result = await interceptor.interceptOceanClusterRequest(
        mockClusterRequest,
        requestContext
      );

      expect(result.estimatedSavings!.breakdown).toBeDefined();
      const breakdown = result.estimatedSavings!.breakdown;
      
      Object.values(breakdown).forEach(savings => {
        expect(savings).toBeGreaterThanOrEqual(0);
      });
    });
  });

  describe('error handling', () => {
    it('should handle policy lookup errors', async () => {
      mockPolicyManager.getPolicy.mockImplementation(() => {
        throw new Error('Policy service unavailable');
      });

      const result = await interceptor.interceptOceanClusterRequest(
        mockClusterRequest,
        requestContext
      );

      // Should fall back to safe defaults
      expect(result.intercepted).toBe(false);
      expect(result.approved).toBe(true);
      expect(result.error).toContain('Policy service unavailable');
    });

    it('should handle approval request failures', async () => {
      mockPolicyManager.getPolicy.mockReturnValue({
        environment: 'prod',
        resourceLimits: {
          maxCpuCores: 1000,
          maxMemoryGb: 1000,
          maxInstanceCount: 100,
          allowedInstanceTypes: ['*'],
          spotPercentageMin: 70,
        },
        autoApply: false,
        requiresApproval: true,
      });

      mockClient.createApprovalRequest.mockRejectedValue(new Error('Approval service down'));

      const result = await interceptor.interceptOceanClusterRequest(
        mockClusterRequest,
        requestContext
      );

      expect(result.approved).toBe(false);
      expect(result.error).toContain('Approval service down');
    });
  });

  describe('configuration validation', () => {
    it('should validate interceptor configuration', () => {
      expect(() => {
        new ResourceRequestInterceptor(
          mockClient,
          mockPolicyManager,
          mockLogger,
          {
            enableInterception: true,
            autoApplyThreshold: 1.5, // Invalid threshold > 1
          }
        );
      }).toThrow('autoApplyThreshold must be between 0 and 1');
    });

    it('should use default configuration when not provided', () => {
      const defaultInterceptor = new ResourceRequestInterceptor(
        mockClient,
        mockPolicyManager,
        mockLogger
      );

      expect(defaultInterceptor).toBeDefined();
    });
  });
});